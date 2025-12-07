const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
require('dotenv').config();

async function createAdmin() {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    
    const User = mongoose.model('User', {
      email: String,
      passwordHash: String,
      role: String,
      name: String,
      isActive: Boolean,
      createdAt: Date,
      updatedAt: Date
    });

    const passwordHash = await bcrypt.hash('Admin@123', 10);
    
    await User.create({
      email: 'admin@example.com',
      passwordHash: passwordHash,
      role: 'admin',
      name: 'System Administrator',
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date()
    });

    console.log('✅ Admin user created: admin@example.com / Admin@123');
    process.exit(0);
  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  }
}

createAdmin();