// Amazon DynamoDB storage. Single table:
//   pk = GROUP#<groupId>, sk = META              -> the group
//   pk = GROUP#<groupId>, sk = MEMBER#<memberId> -> one person in the group
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, DeleteCommand, BatchWriteCommand,
} from '@aws-sdk/lib-dynamodb';

const strip = ({ pk, sk, ...rest }) => rest;

export function dynamoStore(TableName) {
  const db = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
    marshallOptions: { removeUndefinedValues: true },
  });
  const pk = (groupId) => `GROUP#${groupId}`;
  const memberItem = (m) => ({ pk: pk(m.groupId), sk: `MEMBER#${m.id}`, ...m });

  return {
    async getGroup(id) {
      const r = await db.send(new GetCommand({ TableName, Key: { pk: pk(id), sk: 'META' } }));
      return r.Item ? strip(r.Item) : null;
    },
    async putGroup(group) {
      await db.send(new PutCommand({ TableName, Item: { pk: pk(group.id), sk: 'META', ...group } }));
    },
    async listMembers(groupId) {
      const items = [];
      let ExclusiveStartKey;
      do {
        const r = await db.send(new QueryCommand({
          TableName,
          KeyConditionExpression: 'pk = :pk AND begins_with(sk, :m)',
          ExpressionAttributeValues: { ':pk': pk(groupId), ':m': 'MEMBER#' },
          ExclusiveStartKey,
        }));
        items.push(...r.Items.map(strip));
        ExclusiveStartKey = r.LastEvaluatedKey;
      } while (ExclusiveStartKey);
      return items;
    },
    async getMember(groupId, memberId) {
      const r = await db.send(new GetCommand({ TableName, Key: { pk: pk(groupId), sk: `MEMBER#${memberId}` } }));
      return r.Item ? strip(r.Item) : null;
    },
    async putMember(member) {
      await db.send(new PutCommand({ TableName, Item: memberItem(member) }));
    },
    async putMembers(members) {
      for (let i = 0; i < members.length; i += 25) {
        let RequestItems = { [TableName]: members.slice(i, i + 25).map((m) => ({ PutRequest: { Item: memberItem(m) } })) };
        for (let attempt = 0; RequestItems && Object.keys(RequestItems).length; attempt++) {
          if (attempt > 5) throw new Error('DynamoDB batch write kept returning unprocessed items');
          if (attempt) await new Promise((r) => setTimeout(r, 50 * 2 ** attempt));
          const r = await db.send(new BatchWriteCommand({ RequestItems }));
          RequestItems = r.UnprocessedItems;
        }
      }
    },
    async deleteMember(groupId, memberId) {
      await db.send(new DeleteCommand({ TableName, Key: { pk: pk(groupId), sk: `MEMBER#${memberId}` } }));
    },
  };
}
