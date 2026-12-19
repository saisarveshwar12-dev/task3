const mongoose = require('mongoose');

const editHistorySchema = new mongoose.Schema(
  {
    text: { type: String, required: true },
    editedAt: { type: Date, default: Date.now }
  },
  { _id: false }
);

const commentSchema = new mongoose.Schema(
  {
    taskId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Task',
      required: true,
      index: true
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    text: {
      type: String,
      required: [true, 'Comment text is required'],
      trim: true,
      minlength: [1, 'Comment cannot be empty'],
      maxlength: [2000, 'Comment cannot exceed 2000 characters']
    },
    isEdited: {
      type: Boolean,
      default: false
    },
    editHistory: {
      type: [editHistorySchema],
      default: []
    }
  },
  {
    timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' }
  }
);

module.exports = mongoose.model('Comment', commentSchema);
