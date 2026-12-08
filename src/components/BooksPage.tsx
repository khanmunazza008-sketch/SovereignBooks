import React, { useCallback, useEffect, useState } from 'react';
import { Eye, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { ApiError, apiRequest, formatDate, isValidClientISBN } from '../lib/api';
import type { BookRecord, UserRole } from '../types';
import { BookCoverImage } from './RoyalLogo';
import {
  ConfirmModal,
  EmptyState,
  FormField,
  StatusTag,
  TableSkeleton,
  inputClass,
  type FlashMessage,
} from './UiPrimitives';

const STUDIO_BINDINGS = [
  { label: 'Auto-match by category', value: '' },
  {
    label: 'Royal Sapphire Algorithms Binding',
    value: '/src/assets/images/book_algorithms_royal_1796719317196.jpg',
  },
  {
    label: 'Blush Botanical Literary Edition',
    value: '/src/assets/images/book_literature_blush_1796719316341.jpg',
  },
  {
    label: 'Sky-Blue Architectural Monograph',
    value: '/src/assets/images/book_architecture_urban_1796719319101.jpg',
  },
  {
    label: 'Celestial Cobalt Astrophysics Cloth',
    value: '/src/assets/images/book_astrophysics_celestial_1796719319623.jpg',
  },
  {
    label: 'Collector Dusty-Rose & Navy Classic',
    value: '/src/assets/images/book_classics_vintage_1796719318561.jpg',
  },
  {
    label: 'Powder-Blue & Blush Behavioral Edition',
    value: '/src/assets/images/book_psychology_economics_1796719317692.jpg',
  },
];

interface BookFormState {
  isbn: string;
  title: string;
  author: string;
  publisher: string;
  category: string;
  publication_year: string;
  total_copies: string;
  available_copies: string;
  shelf_location: string;
  cover_image: string;
}

const EMPTY_BOOK_FORM: BookFormState = {
  isbn: '',
  title: '',
  author: '',
  publisher: '',
  category: '',
  publication_year: String(new Date().getFullYear()),
  total_copies: '1',
  available_copies: '1',
  shelf_location: '',
  cover_image: '',
};

export function BooksPage({
  role,
  onFlash,
  registerPrimaryAction,
}: {
  role: UserRole;
  onFlash: (flash: FlashMessage) => void;
  registerPrimaryAction?: (node: React.ReactNode) => void;
}) {
  const isLibrarian = role === 'librarian';
  const [books, setBooks] = useState<BookRecord[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [availabilityFilter, setAvailabilityFilter] = useState<'all' | 'available' | 'unavailable'>('all');

  const [detailBook, setDetailBook] = useState<BookRecord | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingBook, setEditingBook] = useState<BookRecord | null>(null);
  const [form, setForm] = useState<BookFormState>(EMPTY_BOOK_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<BookRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadBooks = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set('q', query.trim());
      if (categoryFilter !== 'all') params.set('category', categoryFilter);
      if (availabilityFilter !== 'all') params.set('availability', availabilityFilter);

      const data = await apiRequest<{ books: BookRecord[]; categories: string[] }>(
        `/api/books?${params.toString()}`,
      );
      setBooks(data.books);
      setCategories(data.categories);
    } catch (err) {
      onFlash({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to load books.',
      });
    } finally {
      setLoading(false);
    }
  }, [query, categoryFilter, availabilityFilter, onFlash]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadBooks();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadBooks]);

  const openAdd = useCallback(() => {
    setEditingBook(null);
    setForm(EMPTY_BOOK_FORM);
    setFieldErrors({});
    setFormOpen(true);
  }, []);

  useEffect(() => {
    if (!registerPrimaryAction) return;
    if (isLibrarian) {
      registerPrimaryAction(
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#1E3A8A] px-4 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#172E6E] whitespace-nowrap"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Add Book</span>
        </button>,
      );
    } else {
      registerPrimaryAction(null);
    }
  }, [isLibrarian, openAdd, registerPrimaryAction]);

  const openEdit = (book: BookRecord) => {
    setEditingBook(book);
    setForm({
      isbn: book.isbn,
      title: book.title,
      author: book.author,
      publisher: book.publisher,
      category: book.category,
      publication_year: String(book.publication_year),
      total_copies: String(book.total_copies),
      available_copies: String(book.available_copies),
      shelf_location: book.shelf_location,
      cover_image: book.cover_image || '',
    });
    setFieldErrors({});
    setFormOpen(true);
  };

  const validateForm = (): boolean => {
    const errs: Record<string, string> = {};
    if (!form.isbn.trim()) errs.isbn = 'ISBN is required.';
    else if (!isValidClientISBN(form.isbn)) errs.isbn = 'Enter a valid ISBN-10 or ISBN-13.';
    if (!form.title.trim()) errs.title = 'Title is required.';
    if (!form.author.trim()) errs.author = 'Author is required.';
    if (!form.publisher.trim()) errs.publisher = 'Publisher is required.';
    if (!form.category.trim()) errs.category = 'Category is required.';

    const yr = Number(form.publication_year);
    const maxYear = new Date().getFullYear() + 1;
    if (!Number.isInteger(yr) || yr < 1450 || yr > maxYear) {
      errs.publication_year = `Year must be between 1450 and ${maxYear}.`;
    }

    const total = Number(form.total_copies);
    const avail = Number(form.available_copies);
    if (!Number.isInteger(total) || total < 0) {
      errs.total_copies = 'Total copies must be 0 or greater.';
    }
    if (!Number.isInteger(avail) || avail < 0 || (Number.isInteger(total) && avail > total)) {
      errs.available_copies = 'Available copies must be between 0 and total copies.';
    }
    if (!form.shelf_location.trim()) errs.shelf_location = 'Shelf location is required.';

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;

    setSaving(true);
    try {
      const payload = {
        ...form,
        publication_year: Number(form.publication_year),
        total_copies: Number(form.total_copies),
        available_copies: Number(form.available_copies),
      };
      if (editingBook) {
        const res = await apiRequest<{ message: string }>(`/api/books/${editingBook.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        onFlash({ type: 'success', text: res.message });
      } else {
        const res = await apiRequest<{ message: string }>('/api/books', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        onFlash({ type: 'success', text: res.message });
      }
      setFormOpen(false);
      await loadBooks();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.fieldErrors) setFieldErrors(err.fieldErrors);
        onFlash({ type: 'error', text: err.message });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await apiRequest<{ message: string }>(`/api/books/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      onFlash({ type: 'success', text: res.message });
      setDeleteTarget(null);
      await loadBooks();
    } catch (err) {
      onFlash({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to delete book.',
      });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Search & Filters Bar */}
      <div className="rounded-xl border border-[#D2E0F2] bg-white p-4">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="md:col-span-5">
            <label htmlFor="books-search" className="sr-only">
              Search books by title, author, ISBN, or category
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#48587B]"
                aria-hidden="true"
              />
              <input
                id="books-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search title, author, ISBN, or category..."
                className={`${inputClass()} pl-10`}
              />
            </div>
          </div>

          <div className="md:col-span-3">
            <label htmlFor="books-category-filter" className="sr-only">
              Filter by category
            </label>
            <select
              id="books-category-filter"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className={inputClass()}
            >
              <option value="all">All Categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-4">
            <div
              role="group"
              aria-label="Filter by availability"
              className="flex min-h-[42px] items-center rounded-lg border border-[#D2E0F2] bg-[#F5F8FE] p-1"
            >
              {(['all', 'available', 'unavailable'] as const).map((val) => {
                const active = availabilityFilter === val;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setAvailabilityFilter(val)}
                    className={`flex-1 rounded-md px-2.5 py-1.5 text-xs font-medium capitalize transition-colors duration-150 whitespace-nowrap ${
                      active
                        ? 'bg-white text-[#162040] shadow-xs'
                        : 'text-[#48587B] hover:text-[#162040]'
                    }`}
                  >
                    {val === 'unavailable' ? 'Checked Out' : val}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Results */}
      {loading ? (
        <TableSkeleton />
      ) : books.length === 0 ? (
        <EmptyState
          title="No books match your search"
          description="Try clearing filters or add a new book to the library catalogue."
          actionLabel={isLibrarian ? 'Add Book' : undefined}
          onAction={isLibrarian ? openAdd : undefined}
        />
      ) : (
        <>
          {/* Desktop Table with Hardcover Book Thumbnails */}
          <div className="hidden overflow-hidden rounded-xl border border-[#D2E0F2] bg-white md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#D2E0F2] bg-[#EEF5FD] text-xs font-semibold text-[#162040]">
                  <tr>
                    <th className="px-4 py-3">Edition &amp; Author</th>
                    <th className="px-4 py-3">ISBN</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Shelf</th>
                    <th className="px-4 py-3 text-right">Copies</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF5FD]">
                  {books.map((book) => (
                    <tr key={book.id} className="transition-colors hover:bg-[#F5F8FE]">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3.5">
                          <BookCoverImage
                            coverUrl={book.cover_image}
                            title={book.title}
                            category={book.category}
                            className="h-14 w-11 shrink-0"
                          />
                          <div>
                            <p className="font-semibold text-[#162040]">{book.title}</p>
                            <p className="text-xs text-[#48587B]">
                              {book.author} · {book.publication_year}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono-tabular text-xs text-[#48587B]">
                        {book.isbn}
                      </td>
                      <td className="px-4 py-3 text-[#48587B]">{book.category}</td>
                      <td className="px-4 py-3 font-mono-tabular text-xs text-[#48587B]">
                        {book.shelf_location}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular text-[#162040]">
                        {book.available_copies} / {book.total_copies}
                      </td>
                      <td className="px-4 py-3">
                        <StatusTag status={book.available_copies > 0 ? 'available' : 'unavailable'} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetailBook(book)}
                            aria-label={`View details for ${book.title}`}
                            className="inline-flex h-8 items-center gap-1 rounded-md border border-[#D2E0F2] bg-white px-2.5 text-xs font-medium text-[#162040] hover:bg-[#EEF5FD]"
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>View</span>
                          </button>
                          {isLibrarian && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEdit(book)}
                                aria-label={`Edit ${book.title}`}
                                className="inline-flex h-8 items-center gap-1 rounded-md border border-[#D2E0F2] bg-white px-2.5 text-xs font-medium text-[#1E3A8A] hover:bg-[#EEF5FD]"
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(book)}
                                aria-label={`Delete ${book.title}`}
                                className="inline-flex h-8 items-center gap-1 rounded-md border border-[#F2C2D4] bg-white px-2.5 text-xs font-medium text-[#831843] hover:bg-[#FCE4EC]"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Delete</span>
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Stacked Cards */}
          <div className="space-y-3 md:hidden">
            {books.map((book) => (
              <article
                key={book.id}
                className="rounded-xl border border-[#D2E0F2] bg-white p-4"
              >
                <div className="flex items-start gap-3.5">
                  <BookCoverImage
                    coverUrl={book.cover_image}
                    title={book.title}
                    category={book.category}
                    className="h-20 w-15 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-base font-semibold text-[#162040]">{book.title}</h3>
                      <StatusTag status={book.available_copies > 0 ? 'available' : 'unavailable'} />
                    </div>
                    <p className="mt-0.5 text-xs text-[#48587B]">
                      {book.author} · {book.category}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-[#48587B]">
                      <span className="font-mono-tabular">ISBN: {book.isbn}</span>
                      <span className="font-mono-tabular">Shelf: {book.shelf_location}</span>
                      <span className="font-mono-tabular font-medium text-[#162040]">
                        {book.available_copies} / {book.total_copies} copies
                      </span>
                    </div>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setDetailBook(book)}
                    className="min-h-[38px] flex-1 rounded-lg border border-[#D2E0F2] bg-[#F5F8FE] px-3 py-1.5 text-xs font-medium text-[#162040]"
                  >
                    Details
                  </button>
                  {isLibrarian && (
                    <>
                      <button
                        type="button"
                        onClick={() => openEdit(book)}
                        className="min-h-[38px] flex-1 rounded-lg border border-[#D2E0F2] bg-white px-3 py-1.5 text-xs font-medium text-[#1E3A8A]"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(book)}
                        className="min-h-[38px] flex-1 rounded-lg border border-[#F2C2D4] bg-white px-3 py-1.5 text-xs font-medium text-[#831843]"
                      >
                        Delete
                      </button>
                    </>
                  )}
                </div>
              </article>
            ))}
          </div>
        </>
      )}

      {/* Detail Modal with Large Real Cover Photo */}
      {detailBook && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#162040]/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="book-detail-title"
        >
          <div className="royal-frame w-full max-w-2xl rounded-xl bg-white p-6 shadow-lg">
            <div className="flex items-start justify-between gap-3 border-b border-[#EEF5FD] pb-3">
              <div>
                <h2 id="book-detail-title" className="text-xl font-bold text-[#162040]">
                  {detailBook.title}
                </h2>
                <p className="mt-0.5 text-sm text-[#48587B]">by {detailBook.author}</p>
              </div>
              <button
                type="button"
                onClick={() => setDetailBook(null)}
                aria-label="Close book details"
                className="rounded-lg p-1.5 text-[#48587B] hover:bg-[#EEF5FD]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-5 grid gap-6 sm:grid-cols-12">
              <div className="sm:col-span-4">
                <BookCoverImage
                  coverUrl={detailBook.cover_image}
                  title={detailBook.title}
                  category={detailBook.category}
                  className="aspect-[3/4] w-full"
                />
              </div>

              <dl className="grid grid-cols-2 content-start gap-x-4 gap-y-3 text-sm sm:col-span-8">
                <div>
                  <dt className="text-xs text-[#48587B]">ISBN</dt>
                  <dd className="font-mono-tabular font-medium text-[#162040]">{detailBook.isbn}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[#48587B]">Category</dt>
                  <dd className="font-medium text-[#162040]">{detailBook.category}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[#48587B]">Publisher</dt>
                  <dd className="text-[#162040]">{detailBook.publisher}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[#48587B]">Publication Year</dt>
                  <dd className="font-mono-tabular text-[#162040]">{detailBook.publication_year}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[#48587B]">Shelf Location</dt>
                  <dd className="font-mono-tabular text-[#162040]">{detailBook.shelf_location}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[#48587B]">Added Date</dt>
                  <dd className="font-mono-tabular text-[#162040]">{formatDate(detailBook.added_date)}</dd>
                </div>
                <div className="col-span-2 mt-2 flex items-center justify-between rounded-lg bg-[#EEF5FD] px-3.5 py-2.5">
                  <span className="text-xs font-medium text-[#162040]">
                    Copies Available: <strong className="font-mono-tabular">{detailBook.available_copies}</strong> /{' '}
                    <span className="font-mono-tabular">{detailBook.total_copies}</span>
                  </span>
                  <StatusTag status={detailBook.available_copies > 0 ? 'available' : 'unavailable'} />
                </div>
              </dl>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Book Modal */}
      {formOpen && isLibrarian && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#162040]/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="book-form-title"
        >
          <div className="my-8 w-full max-w-xl rounded-xl border border-[#D2E0F2] bg-white p-6 shadow-lg">
            <div className="flex items-center justify-between border-b border-[#EEF5FD] pb-3">
              <h2 id="book-form-title" className="text-lg font-bold text-[#162040]">
                {editingBook ? 'Edit Book Details' : 'Add New Book'}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                aria-label="Close form"
                className="rounded-lg p-1.5 text-[#48587B] hover:bg-[#EEF5FD]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSave} noValidate className="mt-4 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField id="book-isbn" label="ISBN (10 or 13 digits)" error={fieldErrors.isbn} required>
                  <input
                    id="book-isbn"
                    value={form.isbn}
                    onChange={(e) => setForm({ ...form, isbn: e.target.value })}
                    placeholder="9780143127550"
                    className={`${inputClass(Boolean(fieldErrors.isbn))} font-mono-tabular`}
                  />
                </FormField>
                <FormField id="book-category" label="Category" error={fieldErrors.category} required>
                  <input
                    id="book-category"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    placeholder="Literature"
                    className={inputClass(Boolean(fieldErrors.category))}
                  />
                </FormField>
              </div>

              <FormField id="book-title" label="Book Title" error={fieldErrors.title} required>
                <input
                  id="book-title"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className={inputClass(Boolean(fieldErrors.title))}
                />
              </FormField>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField id="book-author" label="Author" error={fieldErrors.author} required>
                  <input
                    id="book-author"
                    value={form.author}
                    onChange={(e) => setForm({ ...form, author: e.target.value })}
                    className={inputClass(Boolean(fieldErrors.author))}
                  />
                </FormField>
                <FormField id="book-publisher" label="Publisher" error={fieldErrors.publisher} required>
                  <input
                    id="book-publisher"
                    value={form.publisher}
                    onChange={(e) => setForm({ ...form, publisher: e.target.value })}
                    className={inputClass(Boolean(fieldErrors.publisher))}
                  />
                </FormField>
              </div>

              <div className="grid gap-4 sm:grid-cols-4">
                <FormField
                  id="book-year"
                  label="Year"
                  error={fieldErrors.publication_year}
                  required
                >
                  <input
                    id="book-year"
                    type="number"
                    value={form.publication_year}
                    onChange={(e) => setForm({ ...form, publication_year: e.target.value })}
                    className={`${inputClass(Boolean(fieldErrors.publication_year))} font-mono-tabular`}
                  />
                </FormField>
                <FormField
                  id="book-total"
                  label="Total Copies"
                  error={fieldErrors.total_copies}
                  required
                >
                  <input
                    id="book-total"
                    type="number"
                    min={0}
                    value={form.total_copies}
                    onChange={(e) => {
                      const val = e.target.value;
                      setForm((prev) => ({
                        ...prev,
                        total_copies: val,
                        available_copies: editingBook ? prev.available_copies : val,
                      }));
                    }}
                    className={`${inputClass(Boolean(fieldErrors.total_copies))} font-mono-tabular`}
                  />
                </FormField>
                <FormField
                  id="book-avail"
                  label="Available"
                  error={fieldErrors.available_copies}
                  required
                >
                  <input
                    id="book-avail"
                    type="number"
                    min={0}
                    value={form.available_copies}
                    onChange={(e) => setForm({ ...form, available_copies: e.target.value })}
                    className={`${inputClass(Boolean(fieldErrors.available_copies))} font-mono-tabular`}
                  />
                </FormField>
                <FormField
                  id="book-shelf"
                  label="Shelf"
                  error={fieldErrors.shelf_location}
                  required
                >
                  <input
                    id="book-shelf"
                    value={form.shelf_location}
                    onChange={(e) => setForm({ ...form, shelf_location: e.target.value })}
                    placeholder="LIT-B04"
                    className={`${inputClass(Boolean(fieldErrors.shelf_location))} font-mono-tabular`}
                  />
                </FormField>
              </div>

              <FormField id="book-cover-style" label="Edition Cover Photo">
                <select
                  id="book-cover-style"
                  value={form.cover_image}
                  onChange={(e) => setForm({ ...form, cover_image: e.target.value })}
                  className={inputClass()}
                >
                  {STUDIO_BINDINGS.map((b) => (
                    <option key={b.label} value={b.value}>
                      {b.label}
                    </option>
                  ))}
                </select>
              </FormField>

              <div className="flex flex-wrap justify-end gap-3 border-t border-[#EEF5FD] pt-4">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="min-h-[40px] rounded-lg border border-[#D2E0F2] bg-white px-4 py-2 text-sm font-medium text-[#162040] hover:bg-[#EEF5FD]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[40px] rounded-lg bg-[#1E3A8A] px-5 py-2 text-sm font-medium text-white hover:bg-[#172E6E] disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editingBook ? 'Save Changes' : 'Add Book'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete book from catalogue?"
        message={
          deleteTarget
            ? `Are you sure you want to remove "${deleteTarget.title}" (ISBN ${deleteTarget.isbn})? This cannot be undone.`
            : ''
        }
        confirmLabel="Delete Book"
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
