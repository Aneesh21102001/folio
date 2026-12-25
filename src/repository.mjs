// D1-compatible prepared statement interface.
// SQLite adapter uses the same SQL.

export class DocumentRepository {
  constructor(db) {
    this.db = db;
  }

  async list(user) {
    const result = await this.db
      .prepare(`
        SELECT
          d.id,
          d.title,
          d.owner_id,
          d.updated_at,
          d.revision,

          CASE
            WHEN d.owner_id = ? THEN 'owner'
            ELSE access.role
          END AS access_role,

          (
            SELECT COUNT(*)
            FROM shares s
            WHERE s.document_id = d.id
          ) AS shared_count

        FROM documents d

        LEFT JOIN shares access
          ON access.document_id = d.id
          AND access.user_id = ?

        WHERE
          d.owner_id = ?
          OR access.user_id IS NOT NULL

        ORDER BY
          d.updated_at DESC,
          d.id
      `)
      .bind(user, user, user)
      .all();

    return result.results;
  }

  async accessible(id, user) {
    return this.db
      .prepare(`
        SELECT
          d.*,

          CASE
            WHEN d.owner_id = ? THEN 'owner'
            ELSE access.role
          END AS access_role

        FROM documents d

        LEFT JOIN shares access
          ON access.document_id = d.id
          AND access.user_id = ?

        WHERE
          d.id = ?
          AND (
            d.owner_id = ?
            OR access.user_id IS NOT NULL
          )
      `)
      .bind(user, user, id, user)
      .first();
  }

  async insert(doc) {
    await this.db
      .prepare(`
        INSERT INTO documents (
          id,
          owner_id,
          title,
          content,
          revision,
          created_at,
          updated_at
        )
        VALUES (?, ?, ?, ?, 1, ?, ?)
      `)
      .bind(
        doc.id,
        doc.owner_id,
        doc.title,
        JSON.stringify(doc.content),
        doc.created_at,
        doc.updated_at
      )
      .run();
  }

  async update(
    id,
    user,
    revision,
    title,
    content,
    now
  ) {
    const result = await this.db
      .prepare(`
        UPDATE documents
        SET
          title = ?,
          content = ?,
          revision = revision + 1,
          updated_at = ?

        WHERE
          id = ?
          AND revision = ?
          AND (
            owner_id = ?
            OR EXISTS (
              SELECT 1
              FROM shares
              WHERE
                document_id = documents.id
                AND user_id = ?
                AND role = 'editor'
            )
          )
      `)
      .bind(
        title,
        JSON.stringify(content),
        now,
        id,
        revision,
        user,
        user
      )
      .run();

    return result.meta.changes;
  }

  async shares(id) {
    const result = await this.db
      .prepare(`
        SELECT
          user_id,
          role
        FROM shares
        WHERE document_id = ?
        ORDER BY user_id
      `)
      .bind(id)
      .all();

    return result.results;
  }

  async grant(id, user, role) {
    await this.db
      .prepare(`
        INSERT INTO shares (
          document_id,
          user_id,
          role
        )
        VALUES (?, ?, ?)

        ON CONFLICT(document_id, user_id)
        DO UPDATE SET role = excluded.role
      `)
      .bind(id, user, role)
      .run();
  }

  async revoke(id, user) {
    await this.db
      .prepare(`
        DELETE FROM shares
        WHERE
          document_id = ?
          AND user_id = ?
      `)
      .bind(id, user)
      .run();
  }
}