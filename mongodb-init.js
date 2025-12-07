// MongoDB initialization script
db = db.getSiblingDB('admin');

// Create application database and user
db.createUser({
  user: 'namaste_user',
  pwd: 'namaste_password',
  roles: [
    {
      role: 'readWrite',
      db: 'namaste_icd_db',
    },
  ],
});

// Switch to application database
db = db.getSiblingDB('namaste_icd_db');

// Create collections
db.createCollection('namaste_raw');
db.createCollection('namaste_fhir');
db.createCollection('icd_fhir');
db.createCollection('concept_maps');
db.createCollection('reports');
db.createCollection('audit_logs');
db.createCollection('users');
db.createCollection('jobs');

// Create indexes
db.namaste_raw.createIndex({ ingestedAt: -1 });
db.namaste_fhir.createIndex({ id: 1 }, { unique: true });
db.namaste_fhir.createIndex({ 'concept.code': 1 });
db.icd_fhir.createIndex({ id: 1 }, { unique: true });
db.icd_fhir.createIndex({ 'concept.code': 1 });
db.concept_maps.createIndex({ namasteCode: 1 }, { unique: true });
db.concept_maps.createIndex({ 'bestMatch.icdCode': 1 });
db.concept_maps.createIndex({ status: 1 });
db.reports.createIndex({ reportId: 1 }, { unique: true });
db.reports.createIndex({ namasteCode: 1, suggestedIcd: 1, status: 1 });
db.reports.createIndex({ groupKey: 1, status: 1 });
db.reports.createIndex({ reportedAt: -1 });
db.audit_logs.createIndex({ createdAt: -1 });
db.audit_logs.createIndex({ actor: 1 });
db.users.createIndex({ email: 1 }, { unique: true });
db.jobs.createIndex({ jobId: 1 }, { unique: true });
db.jobs.createIndex({ status: 1 });
db.jobs.createIndex({ createdAt: -1 });

// Create initial admin user (password will be hashed by the application)
db.users.insertOne({
  email: 'admin@example.com',
  passwordHash: '$2a$10$YourHashedPasswordHere', // You should generate this
  role: 'admin',
  name: 'System Administrator',
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
});

print('✅ MongoDB initialization completed');