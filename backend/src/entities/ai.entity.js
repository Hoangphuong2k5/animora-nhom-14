import { EntitySchema } from 'typeorm';

/**
 * Entities phân hệ Trợ lý AI — khớp 100% Animora.sql
 * (`dbo.ai_conversations`, `dbo.ai_messages`).
 */
const AiConversationEntity = new EntitySchema({
  name: 'AiConversation',
  tableName: 'ai_conversations',
  columns: {
    conversation_id: { type: 'bigint', primary: true, generated: 'increment' },
    customer_id: { type: 'bigint', nullable: false },
    pet_id: { type: 'bigint', nullable: true },
    title: { type: 'nvarchar', length: 200, nullable: true },
    started_at: { type: 'datetime2', precision: 0, createDate: true },
    updated_at: { type: 'datetime2', precision: 0, updateDate: true },
  },
});

const AiMessageEntity = new EntitySchema({
  name: 'AiMessage',
  tableName: 'ai_messages',
  columns: {
    message_id: { type: 'bigint', primary: true, generated: 'increment' },
    conversation_id: { type: 'bigint', nullable: false },
    sender_role: { type: 'nvarchar', length: 20, nullable: false }, // CUSTOMER | ASSISTANT
    content: { type: 'nvarchar', length: 'MAX', nullable: false },
    created_at: { type: 'datetime2', precision: 0, createDate: true },
  },
});

const AiUsageLogEntity = AiConversationEntity;

export { AiConversationEntity, AiMessageEntity, AiUsageLogEntity };
export default { AiConversationEntity, AiMessageEntity, AiUsageLogEntity };
