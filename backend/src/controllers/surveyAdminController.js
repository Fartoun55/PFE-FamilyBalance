const asyncHandler = require('../utils/asyncHandler');
const {
  listQuestions,
  getQuestion,
  createQuestion,
  updateQuestion,
  setQuestionStatus,
  deleteQuestion,
} = require('../services/surveyAdminService');

const list = asyncHandler(async (req, res) => {
  const result = await listQuestions({
    ageSegment: req.query.ageSegment,
    domain: req.query.domain,
    status: req.query.status,
    search: req.query.search,
  });
  res.status(200).json({ status: 'success', count: result.questions.length, ...result });
});

const detail = asyncHandler(async (req, res) => {
  res.status(200).json({ status: 'success', question: await getQuestion(req.params.id) });
});

const create = asyncHandler(async (req, res) => {
  const question = await createQuestion(req.body);
  res.status(201).json({ status: 'success', message: 'Question ajoutée au questionnaire.', question });
});

const update = asyncHandler(async (req, res) => {
  const question = await updateQuestion(req.params.id, req.body);
  res.status(200).json({ status: 'success', message: 'Question mise à jour.', question });
});

const updateStatus = asyncHandler(async (req, res) => {
  const question = await setQuestionStatus(req.params.id, req.body?.active);
  res.status(200).json({
    status: 'success',
    message: question.active ? 'Question activée.' : 'Question désactivée : elle n’est plus posée.',
    question,
  });
});

const remove = asyncHandler(async (req, res) => {
  await deleteQuestion(req.params.id);
  res.status(200).json({ status: 'success', message: 'Question supprimée.' });
});

module.exports = { list, detail, create, update, updateStatus, remove };
