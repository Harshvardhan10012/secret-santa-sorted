// In-memory storage with the same interface as store-dynamo.mjs.
// Used by the local dev server and the tests only.
const copy = (x) => (x == null ? x : structuredClone(x));

export function memoryStore() {
  const groups = new Map();
  const members = new Map(); // groupId -> Map(memberId -> member)
  const of = (groupId) => {
    if (!members.has(groupId)) members.set(groupId, new Map());
    return members.get(groupId);
  };
  return {
    async getGroup(id) { return copy(groups.get(id)); },
    async putGroup(group) { groups.set(group.id, copy(group)); },
    async listMembers(groupId) { return [...of(groupId).values()].map(copy); },
    async getMember(groupId, memberId) { return copy(of(groupId).get(memberId)); },
    async putMember(m) { of(m.groupId).set(m.id, copy(m)); },
    async putMembers(list) { for (const m of list) of(m.groupId).set(m.id, copy(m)); },
    async deleteMember(groupId, memberId) { of(groupId).delete(memberId); },
  };
}
