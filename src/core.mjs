// API logic, independent of where it runs (AWS Lambda or the local dev server).
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { drawPairs } from './draw.mjs';

const MAX_MEMBERS = 60;
const MIN_MEMBERS = 3;
const KEEP_DAYS = 120; // DynamoDB TTL removes groups after this

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const newId = (bytes) => randomBytes(bytes).toString('base64url');
const hashToken = (t) => createHash('sha256').update(String(t)).digest('hex');
function tokenMatches(token, storedHash) {
  if (!token || !storedHash) return false;
  const a = Buffer.from(hashToken(token), 'hex');
  const b = Buffer.from(storedHash, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

function text(value, max, { multiline = false, required = false, field = 'value' } = {}) {
  let s = value == null ? '' : String(value);
  s = multiline ? s.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ')
                : s.replace(/[\u0000-\u001f\u007f]/g, ' ');
  s = s.trim();
  if (required && !s) throw new HttpError(400, `Please fill in ${field}.`);
  if (s.length > max) throw new HttpError(400, `${field} is too long (max ${max} characters).`);
  return s;
}

function dateOrEmpty(value) {
  const s = text(value, 10, { field: 'the exchange date' });
  if (s && !/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new HttpError(400, 'Exchange date must look like 2026-12-25.');
  return s;
}

function parseBody(body) {
  if (!body) return {};
  try {
    const parsed = JSON.parse(body);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    throw new HttpError(400, 'Request body must be JSON.');
  }
}

const expiresAt = () => Math.floor(Date.now() / 1000) + KEEP_DAYS * 86400;

function publicGroup(group, members) {
  return {
    id: group.id,
    name: group.name,
    budget: group.budget,
    exchangeDate: group.exchangeDate,
    note: group.note,
    drawn: !!group.drawn,
    members: members
      .sort((a, b) => a.joinedAt - b.joinedAt)
      .map((m) => ({ id: m.id, name: m.name, hasWishlist: !!m.wishlist })),
    giftsReady: members.filter((m) => m.giftReady).length,
  };
}

async function loadGroup(store, id) {
  const group = await store.getGroup(id);
  if (!group) throw new HttpError(404, 'This group does not exist (or has expired).');
  return group;
}

function requireAdmin(group, headers) {
  if (!tokenMatches(headers['x-admin-token'], group.adminHash)) {
    throw new HttpError(403, 'Only the organiser can do that.');
  }
}

async function requireMember(store, group, headers) {
  const [memberId, token] = String(headers['x-member'] || '').split('.');
  const member = memberId ? await store.getMember(group.id, memberId) : null;
  if (!member || !tokenMatches(token, member.tokenHash)) {
    throw new HttpError(403, 'This private link is not valid for this group.');
  }
  return member;
}

async function addMember(store, group, members, { name, wishlist }) {
  if (group.drawn) throw new HttpError(409, 'Names have already been drawn. Ask the organiser to reset the draw.');
  if (members.length >= MAX_MEMBERS) throw new HttpError(409, `Groups are limited to ${MAX_MEMBERS} people.`);
  const cleanName = text(name, 40, { required: true, field: 'your name' });
  if (members.some((m) => m.name.toLowerCase() === cleanName.toLowerCase())) {
    throw new HttpError(409, `Someone called "${cleanName}" is already in this group. Add a surname or initial.`);
  }
  const token = newId(18);
  const member = {
    groupId: group.id,
    id: newId(6),
    name: cleanName,
    wishlist: text(wishlist, 1000, { multiline: true, field: 'the wishlist' }),
    tokenHash: hashToken(token),
    giftReady: false,
    receiverId: null,
    joinedAt: Date.now(),
    expiresAt: group.expiresAt,
  };
  await store.putMember(member);
  return { memberId: member.id, memberToken: token };
}

/**
 * @param {{method: string, path: string, headers: Record<string,string>, body?: string, store: object}} req
 * @returns {Promise<{status: number, body: object}>}
 */
export async function handle({ method, path, headers = {}, body, store }) {
  try {
    const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
    return { status: 200, body: await route(method.toUpperCase(), path, lower, body, store) };
  } catch (err) {
    if (err instanceof HttpError) return { status: err.status, body: { error: err.message } };
    console.error(err);
    return { status: 500, body: { error: 'Something went wrong on our side. Please try again.' } };
  }
}

async function route(method, path, headers, rawBody, store) {
  const parts = path.replace(/\/+$/, '').split('/').filter(Boolean); // ['api','groups',id,...]
  if (parts[0] !== 'api' || parts[1] !== 'groups') throw new HttpError(404, 'Not found.');
  const [, , groupId, sub, subId] = parts;
  const input = parseBody(rawBody);

  // POST /api/groups -> create a group; the organiser joins as the first member
  if (!groupId) {
    if (method !== 'POST') throw new HttpError(405, 'Method not allowed.');
    const adminToken = newId(18);
    const group = {
      id: newId(6),
      name: text(input.name, 60, { required: true, field: 'the group name' }),
      budget: text(input.budget, 30, { field: 'the budget' }),
      exchangeDate: dateOrEmpty(input.exchangeDate),
      note: text(input.note, 300, { multiline: true, field: 'the note' }),
      adminHash: hashToken(adminToken),
      drawn: false,
      exclusions: [],
      createdAt: Date.now(),
      expiresAt: expiresAt(),
    };
    const organiserName = text(input.organiserName, 40, { required: true, field: 'your name' });
    await store.putGroup(group);
    const me = await addMember(store, group, [], { name: organiserName, wishlist: input.wishlist });
    return { groupId: group.id, adminToken, ...me };
  }

  const group = await loadGroup(store, groupId);
  const members = await store.listMembers(group.id);

  if (!sub) {
    if (method !== 'GET') throw new HttpError(405, 'Method not allowed.');
    return publicGroup(group, members);
  }

  if (sub === 'members' && !subId && method === 'POST') {
    return addMember(store, group, members, input);
  }

  if (sub === 'members' && subId && method === 'DELETE') {
    requireAdmin(group, headers);
    if (group.drawn) throw new HttpError(409, 'Reset the draw before removing people.');
    if (!members.some((m) => m.id === subId)) throw new HttpError(404, 'That person is not in the group.');
    await store.deleteMember(group.id, subId);
    group.exclusions = (group.exclusions || []).filter(([a, b]) => a !== subId && b !== subId);
    await store.putGroup(group);
    return { ok: true };
  }

  if (sub === 'me') {
    const me = await requireMember(store, group, headers);
    if (method === 'PUT') {
      if ('wishlist' in input) me.wishlist = text(input.wishlist, 1000, { multiline: true, field: 'the wishlist' });
      if ('giftReady' in input) me.giftReady = !!input.giftReady;
      await store.putMember(me);
      const i = members.findIndex((m) => m.id === me.id);
      if (i >= 0) members[i] = me;
    } else if (method !== 'GET') {
      throw new HttpError(405, 'Method not allowed.');
    }
    const receiver = group.drawn && me.receiverId ? members.find((m) => m.id === me.receiverId) : null;
    return {
      group: publicGroup(group, members),
      me: { id: me.id, name: me.name, wishlist: me.wishlist, giftReady: !!me.giftReady },
      // Only the giver ever sees who they are gifting; nobody else, not even the organiser.
      receiver: receiver ? { name: receiver.name, wishlist: receiver.wishlist } : null,
    };
  }

  if (sub === 'admin' && method === 'GET') {
    requireAdmin(group, headers);
    return { ...publicGroup(group, members), exclusions: group.exclusions || [] };
  }

  if (sub === 'exclusions' && method === 'PUT') {
    requireAdmin(group, headers);
    if (group.drawn) throw new HttpError(409, 'Reset the draw before changing who can\'t draw whom.');
    const ids = new Set(members.map((m) => m.id));
    const list = Array.isArray(input.exclusions) ? input.exclusions : [];
    if (list.length > 100) throw new HttpError(400, 'Too many exclusions.');
    const seen = new Set();
    group.exclusions = [];
    for (const pair of list) {
      if (!Array.isArray(pair) || pair.length !== 2) throw new HttpError(400, 'Each exclusion needs two people.');
      const [a, b] = pair.map(String);
      if (!ids.has(a) || !ids.has(b) || a === b) throw new HttpError(400, 'Exclusions must name two different people in the group.');
      const key = [a, b].sort().join('|');
      if (!seen.has(key)) {
        seen.add(key);
        group.exclusions.push([a, b]);
      }
    }
    await store.putGroup(group);
    return { exclusions: group.exclusions };
  }

  if (sub === 'draw' && method === 'POST') {
    requireAdmin(group, headers);
    if (group.drawn) throw new HttpError(409, 'Names have already been drawn.');
    if (members.length < MIN_MEMBERS) throw new HttpError(409, `You need at least ${MIN_MEMBERS} people to draw names.`);
    const pairs = drawPairs(members.map((m) => m.id), group.exclusions || []);
    if (!pairs) throw new HttpError(409, 'No fair draw is possible with these exclusions. Remove one and try again.');
    for (const m of members) m.receiverId = pairs[m.id];
    await store.putMembers(members);
    group.drawn = true;
    group.drawnAt = Date.now();
    await store.putGroup(group);
    return { ok: true, count: members.length };
  }

  if (sub === 'reset' && method === 'POST') {
    requireAdmin(group, headers);
    for (const m of members) {
      m.receiverId = null;
      m.giftReady = false;
    }
    await store.putMembers(members);
    group.drawn = false;
    delete group.drawnAt;
    await store.putGroup(group);
    return { ok: true };
  }

  throw new HttpError(404, 'Not found.');
}
