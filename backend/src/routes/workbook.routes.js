import express from 'express';
import { createUpload } from '../middleware/upload.js';
import { analysisLimiter } from '../middleware/rateLimiter.js';
import {
  getWorkbook,
  listActions,
  updateGateQuestion,
  createGateQuestion,
  deleteGateQuestion,
  createItem,
  updateItem,
  deleteItem,
  addProgress,
  updateProgress,
  deleteProgress,
  listNotes,
  getNote,
  parseNoteFile,
  deleteNote,
  draftNoteSummary,
  saveNoteSummary,
  splitByProject,
  findProjects,
  suggestAdvancement,
  applyAdvancement,
  draftStatusSummary,
  listStatusReports,
  getStatusReport,
  saveStatusReport,
  markStatusReportSent,
  deleteStatusReport,
} from '../controllers/workbook.controller.js';

const router = express.Router();
const upload = createUpload({ exts: ['pdf', 'docx', 'txt', 'md'] });

// Workbook actions across projects, or everything one person owns (overview and profile pages)
router.get('/actions', listActions);

// Whole workbook for a project: gate questions, items (with their progress log)
router.get('/projects/:projectId', getWorkbook);
router.post('/projects/:projectId/gate-questions', createGateQuestion);
router.put('/gate-questions/:id', updateGateQuestion);
router.delete('/gate-questions/:id', deleteGateQuestion);

router.post('/projects/:projectId/items', createItem);
router.put('/items/:id', updateItem);
router.delete('/items/:id', deleteItem);

router.post('/items/:id/progress', addProgress);
router.put('/progress/:id', updateProgress);
router.delete('/progress/:id', deleteProgress);

// The workbook's own meeting notes
router.get('/projects/:projectId/notes', listNotes);
router.post('/projects/:projectId/notes/parse', upload.single('file'), parseNoteFile);
// Multi-project page: read a file with no project chosen yet, and split a transcript by project
router.post('/notes/parse', upload.single('file'), parseNoteFile);
router.post('/split', analysisLimiter, splitByProject);
router.post('/split/projects', analysisLimiter, findProjects);
router.get('/notes/:id', getNote);
router.delete('/notes/:id', deleteNote);
router.post('/notes/:id/summary', analysisLimiter, draftNoteSummary);
router.put('/notes/:id/summary', saveNoteSummary);

// Add advancement: draft proposals from a note, then apply the ticked ones
router.post('/projects/:projectId/advancements/suggest', analysisLimiter, suggestAdvancement);
router.post('/projects/:projectId/advancements/apply', applyAdvancement);

// Status report: the AI writes the management summary paragraph from the lists the page sends
router.post('/projects/:projectId/status-summary', analysisLimiter, draftStatusSummary);

// Saved status reports, with when each was last sent
router.get('/projects/:projectId/status-reports', listStatusReports);
router.post('/projects/:projectId/status-reports', saveStatusReport);
router.get('/status-reports/:id', getStatusReport);
router.put('/status-reports/:id/sent', markStatusReportSent);
router.delete('/status-reports/:id', deleteStatusReport);

export default router;
