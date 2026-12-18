import { AppDataSource } from '../config/data-source.js';
import { inferServiceKind } from './service.repository.js';

function hydrateConversationRow(row) {
  if (!row) return null;
  return {
    conversation_id: Number(row.conversation_id),
    AIConversationID: Number(row.conversation_id),
    id: Number(row.conversation_id),
    customer_id: Number(row.customer_id),
    CustomerID: Number(row.customer_id),
    pet_id: row.pet_id !== null && row.pet_id !== undefined ? Number(row.pet_id) : null,
    title: row.title || null,
    ConversationTitle: row.title || null,
    ConversationStatus: 'Active',
    started_at: row.started_at,
    StartedAt: row.started_at,
    updated_at: row.updated_at,
  };
}

function hydrateMessageRow(row) {
  if (!row) return null;
  const sender = String(row.sender_role || 'CUSTOMER').toUpperCase();
  return {
    message_id: Number(row.message_id),
    AIConversationMessageID: Number(row.message_id),
    id: Number(row.message_id),
    conversation_id: Number(row.conversation_id),
    AIConversationID: Number(row.conversation_id),
    sender_role: sender,
    SenderType: sender === 'ASSISTANT' ? 'Assistant' : 'Customer',
    role: sender === 'ASSISTANT' ? 'assistant' : 'user',
    content: row.content,
    MessageContent: row.content,
    created_at: row.created_at,
    SentAt: row.created_at,
  };
}

/**
 * AiRepository — 100% SQL Server `dbo.ai_conversations`, `dbo.ai_messages`, `dbo.customers`, `dbo.pets`, `dbo.services`.
 */
class AiRepository {
  constructor(dataSource = AppDataSource) {
    this.dataSource = dataSource;
  }

  async resolveCustomerByUserId(userId) {
    const rows = await this.dataSource.query(
      `SELECT c.customer_id, c.customer_id AS CustomerID, c.user_id, c.user_id AS UserID,
              u.full_name, u.full_name AS FullName, u.email
       FROM dbo.customers c
       INNER JOIN dbo.users u ON u.user_id = c.user_id
       WHERE c.user_id = @0`,
      [Number(userId)]
    );
    return rows?.[0] || null;
  }

  async findPetById(petId) {
    const rows = await this.dataSource.query(
      `SELECT p.pet_id AS PetID, p.pet_name AS PetName, p.birth_date AS BirthDate,
              p.gender AS Gender, p.customer_id AS CustomerID, p.weight_kg AS WeightKg,
              p.is_hidden,
              ps.species_name AS SpeciesName, ps.species_code AS SpeciesCode,
              pb.breed_name AS BreedName, c.user_id AS OwnerUserID
       FROM dbo.pets p
       LEFT JOIN dbo.pet_species ps ON ps.species_id = p.species_id
       LEFT JOIN dbo.pet_breeds pb ON pb.breed_id = p.breed_id
       LEFT JOIN dbo.customers c ON c.customer_id = p.customer_id
       WHERE p.pet_id = @0 AND p.is_hidden = 0`,
      [Number(petId)]
    );
    const row = rows?.[0];
    if (!row) return null;
    return {
      ...row,
      id: Number(row.PetID),
      name: row.PetName,
      species: row.SpeciesName,
      breed: row.BreedName,
      weight: row.WeightKg !== null ? Number(row.WeightKg) : null,
      birth_date: row.BirthDate,
      owner_id: row.OwnerUserID ? Number(row.OwnerUserID) : null,
      customer_id: row.CustomerID ? Number(row.CustomerID) : null,
    };
  }

  async createConversation(customerId, title = null, petId = null) {
    const rows = await this.dataSource.query(
      `INSERT INTO dbo.ai_conversations (customer_id, pet_id, title)
       OUTPUT INSERTED.*
       VALUES (@0, @1, @2)`,
      [Number(customerId), petId ? Number(petId) : null, title ? String(title).slice(0, 200) : null]
    );
    return hydrateConversationRow(rows?.[0]);
  }

  async findConversationById(id) {
    const rows = await this.dataSource.query(
      `SELECT * FROM dbo.ai_conversations WHERE conversation_id = @0`,
      [Number(id)]
    );
    return hydrateConversationRow(rows?.[0]);
  }

  async findConversationsByCustomer(customerId, { after_id, page = 1, limit = 20 } = {}) {
    const cid = Number(customerId);
    const lim = Math.max(1, Math.min(Math.trunc(Number(limit)) || 20, 100));
    const pg = Math.max(1, Math.trunc(Number(page)) || 1);

    const countRows = await this.dataSource.query(
      `SELECT COUNT(*) AS total FROM dbo.ai_conversations WHERE customer_id = @0`,
      [cid]
    );
    const total = Number(countRows?.[0]?.total ?? 0);

    let rows = [];
    if (after_id) {
      rows = await this.dataSource.query(
        `SELECT *
         FROM dbo.ai_conversations
         WHERE customer_id = @0 AND conversation_id < @1
         ORDER BY conversation_id DESC
         OFFSET 0 ROWS FETCH NEXT CAST(@2 AS INT) ROWS ONLY`,
        [cid, Number(after_id), lim]
      );
    } else {
      const offset = (pg - 1) * lim;
      rows = await this.dataSource.query(
        `SELECT *
         FROM dbo.ai_conversations
         WHERE customer_id = @0
         ORDER BY conversation_id DESC
         OFFSET CAST(@1 AS INT) ROWS FETCH NEXT CAST(@2 AS INT) ROWS ONLY`,
        [cid, offset, lim]
      );
    }

    const items = rows.map(hydrateConversationRow);
    const nextCursor = items.length > 0 ? items[items.length - 1].conversation_id : null;
    return { items, total, page: pg, limit: lim, nextCursor };
  }

  async createMessage(conversationId, role, content) {
    const senderRole = String(role || '').toLowerCase() === 'assistant' ? 'ASSISTANT' : 'CUSTOMER';
    const rows = await this.dataSource.query(
      `INSERT INTO dbo.ai_messages (conversation_id, sender_role, content)
       OUTPUT INSERTED.*
       VALUES (@0, @1, @2);
       UPDATE dbo.ai_conversations SET updated_at = SYSDATETIME() WHERE conversation_id = @0;`,
      [Number(conversationId), senderRole, String(content || '')]
    );
    return hydrateMessageRow(rows?.[0]);
  }

  async findMessages(conversationId, { after_id, page = 1, limit = 50 } = {}) {
    const convId = Number(conversationId);
    const lim = Math.max(1, Math.min(Math.trunc(Number(limit)) || 50, 200));
    const pg = Math.max(1, Math.trunc(Number(page)) || 1);

    const countRows = await this.dataSource.query(
      `SELECT COUNT(*) AS total FROM dbo.ai_messages WHERE conversation_id = @0`,
      [convId]
    );
    const total = Number(countRows?.[0]?.total ?? 0);

    let rows = [];
    if (after_id) {
      rows = await this.dataSource.query(
        `SELECT *
         FROM dbo.ai_messages
         WHERE conversation_id = @0 AND message_id > @1
         ORDER BY message_id ASC
         OFFSET 0 ROWS FETCH NEXT CAST(@2 AS INT) ROWS ONLY`,
        [convId, Number(after_id), lim]
      );
    } else {
      const offset = (pg - 1) * lim;
      rows = await this.dataSource.query(
        `SELECT *
         FROM dbo.ai_messages
         WHERE conversation_id = @0
         ORDER BY message_id ASC
         OFFSET CAST(@1 AS INT) ROWS FETCH NEXT CAST(@2 AS INT) ROWS ONLY`,
        [convId, offset, lim]
      );
    }

    const items = rows.map(hydrateMessageRow);
    const nextCursor = items.length > 0 ? items[items.length - 1].message_id : null;
    return { items, total, page: pg, limit: lim, nextCursor };
  }

  async findRecentMessages(conversationId, limit = 10) {
    const lim = Math.max(1, Math.min(Math.trunc(Number(limit)) || 10, 50));
    const rows = await this.dataSource.query(
      `SELECT *
       FROM dbo.ai_messages
       WHERE conversation_id = @0
       ORDER BY message_id DESC
       OFFSET 0 ROWS FETCH NEXT CAST(@1 AS INT) ROWS ONLY`,
      [Number(conversationId), lim]
    );
    return rows.reverse().map(hydrateMessageRow);
  }

  async findSuggestedServices(serviceKind, limit = 3) {
    const lim = Math.max(1, Math.min(Math.trunc(Number(limit)) || 3, 20));
    const kindParam =
      serviceKind === 'medical' ? 'MEDICAL' : serviceKind === 'care' ? 'CARE' : null;

    const rows = await this.dataSource.query(
      `SELECT
         s.service_id AS ServiceID, s.service_code, s.service_name AS ServiceName,
         sc.category_name AS CategoryName, s.service_kind,
         s.duration_minutes AS EstimatedDurationMinutes,
         ISNULL((SELECT MIN(price) FROM dbo.service_prices sp WHERE sp.service_id = s.service_id AND sp.is_active = 1), 0) AS BasePrice
       FROM dbo.services s
       LEFT JOIN dbo.service_categories sc ON sc.service_category_id = s.service_category_id
       WHERE s.is_active = 1
         AND (@0 IS NULL OR s.service_kind = @0)
       ORDER BY s.service_id ASC
       OFFSET 0 ROWS FETCH NEXT CAST(@1 AS INT) ROWS ONLY`,
      [kindParam, lim]
    );

    return rows.map((r) => ({
      ...r,
      service_kind: String(r.service_kind || inferServiceKind(r.CategoryName)).toLowerCase(),
    }));
  }
}

const defaultAiRepository = new AiRepository();
export { defaultAiRepository, AiRepository };
export default defaultAiRepository;
