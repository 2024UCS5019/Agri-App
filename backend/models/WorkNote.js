const mongoose = require('mongoose');

const workNoteSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
      index: true,
    },
    question: {
      type: String,
      required: [true, 'Question is required'],
      trim: true,
      maxlength: 1000,
    },
    answer: {
      type: String,
      required: [true, 'Answer is required'],
      trim: true,
    },
    crop: {
      type: String,
      default: '',
    },
    soil: {
      type: String,
      default: '',
    },
    implement: {
      type: String,
      default: '',
    },
    cost: {
      type: String,
      default: '',
    },
  },
  {
    collection: 'workNotes',
    timestamps: { createdAt: true, updatedAt: false },
  }
);

const WorkNote = mongoose.models.WorkNote || mongoose.model('WorkNote', workNoteSchema);

module.exports = WorkNote;
