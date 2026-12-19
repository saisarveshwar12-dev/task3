const mongoose = require('mongoose');

const DEFAULT_COLUMNS = ['To Do', 'In Progress', 'Review', 'Done'];

const projectSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Project name is required'],
      trim: true,
      minlength: [2, 'Project name must be at least 2 characters'],
      maxlength: [100, 'Project name cannot exceed 100 characters']
    },
    description: {
      type: String,
      trim: true,
      maxlength: [1000, 'Description cannot exceed 1000 characters'],
      default: ''
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    members: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    ],
    status: {
      type: String,
      enum: ['Planning', 'Active', 'On Hold', 'Completed'],
      default: 'Active'
    },
    visibility: {
      type: String,
      enum: ['private', 'team'],
      default: 'private'
    },
    columns: {
      type: [String],
      default: () => [...DEFAULT_COLUMNS]
    },
    color: {
      type: String,
      default: '#6366f1'
    },
    startDate: {
      type: Date,
      default: Date.now
    },
    dueDate: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' }
  }
);

projectSchema.pre('save', function ensureOwnerInMembers(next) {
  if (this.ownerId) {
    const ownerStr = this.ownerId.toString();
    const hasOwner = this.members.some((m) => m.toString() === ownerStr);
    if (!hasOwner) {
      this.members.unshift(this.ownerId);
    }
  }
  if (!this.columns || this.columns.length === 0) {
    this.columns = [...DEFAULT_COLUMNS];
  }
  next();
});

module.exports = mongoose.model('Project', projectSchema);
