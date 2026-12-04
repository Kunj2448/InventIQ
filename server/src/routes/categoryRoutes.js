const express = require('express');
const {
  createCategory,
  getCategories,
  getCategoryOptions,
  getCategoryById,
  updateCategory,
  deleteCategory,
} = require('../controllers/categoryController');
const { protect, authorize } = require('../middleware/authMiddleware');
const { validateBody, validateObjectIdParam } = require('../middleware/validateMiddleware');
const { categorySchema, categoryUpdateSchema } = require('../validators/domainValidators');

const router = express.Router();

router.use(protect);

router.get('/options', getCategoryOptions);

router.route('/')
  .get(getCategories)
  .post(authorize('admin'), validateBody(categorySchema), createCategory);

router.route('/:id')
  .all(validateObjectIdParam('id'))
  .get(getCategoryById)
  .put(authorize('admin'), validateBody(categoryUpdateSchema), updateCategory)
  .delete(authorize('admin'), deleteCategory);

module.exports = router;
