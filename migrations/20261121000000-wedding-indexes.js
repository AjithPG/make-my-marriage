// Indexes for wedding onboarding (FEAT-003, Database Design §4).
// Keep in sync with the `schema.index()` calls in
// src/modules/weddings/models/{wedding,membership}.model.ts.

/** @type {Record<string, Array<[Record<string, 1 | -1>, import('mongodb').CreateIndexesOptions?]>>} */
const INDEXES = {
  weddings: [
    [{ slug: 1 }, { unique: true }],
    // One wedding per account in V1 (FEAT-003). Dropped when V2 allows more.
    [{ createdBy: 1 }, { unique: true }],
  ],
  memberships: [
    [{ weddingId: 1, userId: 1 }, { unique: true }],
    [{ userId: 1 }],
  ],
};

module.exports = {
  async up(db) {
    for (const [collection, indexes] of Object.entries(INDEXES)) {
      for (const [keys, options] of indexes) {
        await db.collection(collection).createIndex(keys, options ?? {});
      }
    }
  },

  async down(db) {
    for (const [collection, indexes] of Object.entries(INDEXES)) {
      for (const [keys] of indexes) {
        await db
          .collection(collection)
          .dropIndex(keys)
          .catch((error) => {
            // IndexNotFound / NamespaceNotFound: already gone.
            if (error.code !== 27 && error.code !== 26) throw error;
          });
      }
    }
  },
};
