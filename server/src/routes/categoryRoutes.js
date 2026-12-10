const express = require('express');
const {
  createCategory,
  getCategories,
  getCategoryOptions,
  getCategoryById,
  updateCategory,
  deleteCategory,
} = require('../controllers/categoryController');
const { requireOperationalAccess } = require('../middleware/authMiddleware');
const { validateBody, validateObjectIdParam } = require('../middleware/validateMiddleware');
const { categorySchema, categoryUpdateSchema } = require('../validators/domainValidators');

const router = express.Router();

router.get('/options', requireOperationalAccess('categories:read'), getCategoryOptions);

router.route('/')
  .get(requireOperationalAccess('categories:read'), getCategories)
  .post(requireOperationalAccess('categories:write'), validateBody(categorySchema), createCategory);

router.route('/:id')
  .all(validateObjectIdParam('id'))
  .get(requireOperationalAccess('categories:read'), getCategoryById)
  .put(requireOperationalAccess('categories:write'), validateBody(categoryUpdateSchema), updateCategory)
  .delete(requireOperationalAccess('categories:write'), deleteCategory);

module.exports = router;
