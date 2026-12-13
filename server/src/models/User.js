const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

/**
 * User Schema
 * Purpose: Store Admin and Staff user accounts for access control.
 * - Admin: Full access (Products, Categories, Suppliers, Staff, Purchases, Sales, Reports).
 * - Staff: Limited access (Record Customer Sales, View Products, View Stock).
 */
const userSchema = new mongoose.Schema(
  {
    employeeId: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    fullName: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
      minlength: [2, 'Full name must be at least 2 characters long'],
      maxlength: [100, 'Full name cannot exceed 100 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email address is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [
        /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,
        'Please provide a valid email address',
      ],
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [6, 'Password must be at least 6 characters long'],
      select: false, // Security: Prevents returning password hash in query results by default
    },
    phone: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true,
    },
    role: {
      type: String,
      enum: {
        values: ['admin', 'staff'],
        message: 'Role must be either admin or staff',
      },
      required: [true, 'User role is required'],
      default: 'staff',
      lowercase: true,
      index: true,
    },
    profileImage: {
      type: String,
      trim: true,
      default: '',
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    // --- InventIQ 3.0 Global Identity Fields ---
    platformRole: {
      type: String,
      enum: ['super_admin', 'user'],
      default: 'user',
      immutable: true,
    },
    accountType: {
      type: String,
      enum: ['company_admin', 'staff', null],
      default: null,
    },
    emailVerifiedAt: {
      type: Date,
      default: null,
    },
    accountStatus: {
      type: String,
      enum: ['active', 'suspended'],
      default: 'active',
      index: true,
    },
    mfaEnabled: {
      type: Boolean,
      default: false,
    },
    mfaSecretEncrypted: {
      type: String,
      default: null,
      select: false,
    },
    mfaPendingSecretEncrypted: {
      type: String,
      default: null,
      select: false,
    },
    mfaPendingExpiresAt: {
      type: Date,
      default: null,
      select: false,
    },
    mfaEnrollmentTokenHash: {
      type: String,
      default: null,
      select: false,
    },
    mfaEnrollmentTokenExpiresAt: {
      type: Date,
      default: null,
      select: false,
    },
    personalPreferences: {
      theme: {
        type: String,
        enum: ['light', 'dark', 'system'],
        default: 'system',
      },
      compactView: {
        type: Boolean,
        default: false,
      },
      notificationPreferences: {
        emailSecurityAlerts: {
          type: Boolean,
          default: true,
        },
        emailConnectionUpdates: {
          type: Boolean,
          default: true,
        },
        emailOperationalAlerts: {
          type: Boolean,
          default: false,
        },
        inAppOperationalAlerts: {
          type: Boolean,
          default: true,
        },
        inAppAnnouncements: {
          type: Boolean,
          default: true,
        },
      },
    },
    mfaRecoveryCodeHashes: {
      type: [String],
      default: [],
      select: false,
    },
    mfaLastAcceptedStep: {
      type: Number,
      default: null,
      select: false,
    },
    mfaFailedAttempts: {
      type: Number,
      default: 0,
      select: false,
    },
    mfaLockUntil: {
      type: Date,
      default: null,
      select: false,
    },
    mfaResetAt: {
      type: Date,
      default: null,
    },
    passwordRecoveryCodeHashes: {
      type: [String],
      default: [],
      select: false,
    },
    passwordRecoveryCodesGeneratedAt: {
      type: Date,
      default: null,
    },
    passwordRecoveryCodesAcknowledgedAt: {
      type: Date,
      default: null,
    },
    passwordRecoveryFailedAttempts: {
      type: Number,
      default: 0,
      select: false,
    },
    passwordRecoveryLockUntil: {
      type: Date,
      default: null,
      select: false,
    },
    termsAcceptedAt: {
      type: Date,
      default: null,
    },
    termsVersion: {
      type: String,
      trim: true,
      default: '',
    },
    lastLogin: {
      type: Date,
      default: null,
    },
    passwordChangedAt: {
      type: Date,
      default: null,
    },
    failedLoginAttempts: {
      type: Number,
      default: 0,
      select: false,
    },
    lockUntil: {
      type: Date,
      default: null,
      select: false,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true, // Automatically manages createdAt and updatedAt
  }
);

// Hash password before saving if modified (Async pre-save hook for Mongoose 8/9)
userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  if (Buffer.byteLength(String(this.password), 'utf8') > 72) {
    throw new Error('Password must not exceed 72 UTF-8 bytes.');
  }
  const isIsolatedTestEnv =
    process.env.NODE_ENV === 'test' &&
    process.env.APP_ENV !== 'production' &&
    process.env.APP_ENV !== 'staging';
  const rounds = isIsolatedTestEnv ? 4 : 10;
  const salt = await bcrypt.genSalt(rounds);
  this.password = await bcrypt.hash(this.password, salt);
  if (!this.isNew) {
    this.passwordChangedAt = new Date();
  }
});

// Instance method to compare candidate password with stored hash
userSchema.methods.comparePassword = async function (candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

// Strip sensitive fields when serializing User document to JSON
userSchema.methods.toJSON = function () {
  const user = this.toObject();
  delete user.password;
  delete user.mfaSecretEncrypted;
  delete user.mfaPendingSecretEncrypted;
  delete user.mfaPendingExpiresAt;
  delete user.mfaEnrollmentTokenHash;
  delete user.mfaEnrollmentTokenExpiresAt;
  delete user.mfaRecoveryCodeHashes;
  delete user.mfaLastAcceptedStep;
  delete user.mfaFailedAttempts;
  delete user.mfaLockUntil;
  delete user.passwordRecoveryCodeHashes;
  delete user.passwordRecoveryFailedAttempts;
  delete user.passwordRecoveryLockUntil;
  delete user.failedLoginAttempts;
  delete user.lockUntil;
  return user;
};

// Block platformRole escalation via update queries
function blockPlatformRoleMutation() {
  const update = this.getUpdate() || {};
  const setFields = update.$set || {};
  const unsetFields = update.$unset || {};
  if (
    Object.prototype.hasOwnProperty.call(update, 'platformRole') ||
    Object.prototype.hasOwnProperty.call(setFields, 'platformRole') ||
    Object.prototype.hasOwnProperty.call(unsetFields, 'platformRole')
  ) {
    throw new Error('platformRole is immutable and cannot be modified via update operations.');
  }
}
userSchema.pre('updateOne', blockPlatformRoleMutation);
userSchema.pre('updateMany', blockPlatformRoleMutation);
userSchema.pre('findOneAndUpdate', blockPlatformRoleMutation);
userSchema.pre('replaceOne', blockPlatformRoleMutation);
userSchema.pre('findOneAndReplace', blockPlatformRoleMutation);

userSchema.index({ role: 1, isActive: 1 });
userSchema.index({ platformRole: 1, accountStatus: 1 });
userSchema.index({ accountType: 1, accountStatus: 1 });
// Enforce at most ONE designated Super Admin in the entire database
userSchema.index(
  { platformRole: 1 },
  { unique: true, partialFilterExpression: { platformRole: 'super_admin' } }
);

const User = mongoose.models.User || mongoose.model('User', userSchema);
module.exports = User;
