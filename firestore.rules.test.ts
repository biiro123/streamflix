// Verification specification for StreamFlix Dirty Dozen security rules payloads.
// Used alongside @firebase/eslint-plugin-security-rules validation.
export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Shadow Field Injection on Title', collection: 'titles', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Oversized / Invalid ID Poisoning', collection: 'titles', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Unverified Email Admin Spoof', collection: 'admins', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Customer Catalog Tampering', collection: 'titles', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Cross-User PII Private Read', collection: 'users/private', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Self-Assigned Admin Escalation', collection: 'admins', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Forged CreatedAt Timestamp', collection: 'supportTickets', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Ticket UserId Spoofing', collection: 'supportTickets', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Mutating Resolved Support Ticket', collection: 'supportTickets', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Unauthorized Collection List Scrape', collection: 'supportTickets', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Unbounded Tags Array Poisoning', collection: 'titles', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Audit Log Mutation or Deletion', collection: 'auditLogs', expected: 'PERMISSION_DENIED' },
] as const;
