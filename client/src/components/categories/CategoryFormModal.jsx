import React, { useState, useEffect } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/FormControls';
import { InlineAlert } from '@/components/ui/InlineAlert';

export function CategoryFormModal({
  isOpen,
  onClose,
  onSubmit,
  initialData = null,
  loading = false,
  serverError = '',
}) {
  const isEdit = Boolean(initialData?._id);
  const [categoryName, setCategoryName] = useState('');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (!isOpen) return;
    if (initialData) {
      setCategoryName(initialData.categoryName || '');
      setDescription(initialData.description || '');
      setIsActive(initialData.isActive !== undefined ? Boolean(initialData.isActive) : true);
    } else {
      setCategoryName('');
      setDescription('');
      setIsActive(true);
    }
    setErrors({});
  }, [isOpen, initialData]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    const trimmed = categoryName.trim();
    if (!trimmed || trimmed.length < 2) {
      nextErrors.categoryName = 'Category name must be at least 2 characters.';
    } else if (trimmed.length > 50) {
      nextErrors.categoryName = 'Category name cannot exceed 50 characters.';
    }
    if (description.trim().length > 250) {
      nextErrors.description = 'Description cannot exceed 250 characters.';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || loading) return;

    await onSubmit({
      categoryName: trimmed,
      description: description.trim(),
      isActive,
    });
  };

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      size="sm"
      title={isEdit ? 'Edit Category' : 'Add Category'}
      description={
        isEdit
          ? 'Update category name, description, or active visibility.'
          : 'Create a new product category for catalog organization.'
      }
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button type="submit" form="category-form" isLoading={loading} disabled={loading}>
            {isEdit ? 'Save Changes' : 'Create Category'}
          </Button>
        </>
      }
    >
      <form id="category-form" onSubmit={handleSubmit} className="space-y-4">
        {serverError && (
          <InlineAlert variant="error" title="Could not save category">
            {serverError}
          </InlineAlert>
        )}

        <Input
          label="Category Name"
          required
          placeholder="e.g., Audio & Bluetooth Earbuds"
          maxLength={50}
          value={categoryName}
          onChange={(e) => setCategoryName(e.target.value)}
          error={errors.categoryName}
        />

        <Textarea
          label="Description (Optional)"
          placeholder="Brief description of products in this category..."
          maxLength={250}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          error={errors.description}
        />

        <label className="flex items-center gap-2.5 text-xs text-foreground cursor-pointer select-none">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
            className="h-4 w-4 rounded border-border accent-primary cursor-pointer"
          />
          <span>Active category (available in catalog selectors)</span>
        </label>
      </form>
    </Dialog>
  );
}
