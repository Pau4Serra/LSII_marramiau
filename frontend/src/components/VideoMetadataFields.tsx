import { KeyboardEvent, useEffect, useState } from 'react';
import axios from 'axios';
import { Category } from '../types/category';
import { getEnv } from '../utils/Env';
import './VideoMetadataFields.css';

const MAX_TAGS = 50;
const MAX_TAG_LENGTH = 100;

interface VideoMetadataFieldsProps {
  idPrefix: string;
  category: string | null;
  tags: string[];
  disabled?: boolean;
  onCategoryChange: (category: string | null) => void;
  onTagsChange: (tags: string[]) => void;
}

export default function VideoMetadataFields({
  idPrefix,
  category,
  tags,
  disabled = false,
  onCategoryChange,
  onTagsChange,
}: VideoMetadataFieldsProps) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [tagError, setTagError] = useState('');

  useEffect(() => {
    let active = true;
    axios
      .get<Category[]>(`${getEnv().API_BASE_URL}/categories`)
      .then((response) => {
        if (!Array.isArray(response.data)) throw new Error('Invalid category response');
        if (active) setCategories(response.data);
      })
      .catch(() => {
        if (active) setCategoriesError('Categories could not be loaded. Please try again later.');
      })
      .finally(() => {
        if (active) setCategoriesLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const addTag = () => {
    const tag = tagInput.trim();
    if (!tag) {
      setTagInput('');
      setTagError('');
      return;
    }
    if (tag.length > MAX_TAG_LENGTH) {
      setTagError(`Tags must be ${MAX_TAG_LENGTH} characters or fewer.`);
      return;
    }
    if (tags.some((existing) => existing.toLowerCase() === tag.toLowerCase())) {
      setTagInput('');
      setTagError('');
      return;
    }
    if (tags.length >= MAX_TAGS) {
      setTagError(`A video can have up to ${MAX_TAGS} tags.`);
      return;
    }

    onTagsChange([...tags, tag]);
    setTagInput('');
    setTagError('');
  };

  const handleTagKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      addTag();
    }
  };

  return (
    <div className="video-metadata-fields">
      <label htmlFor={`${idPrefix}-category`}>Category</label>
      <select
        id={`${idPrefix}-category`}
        value={category ?? ''}
        onChange={(event) => onCategoryChange(event.target.value || null)}
        disabled={disabled || categoriesLoading || categories.length === 0}
      >
        <option value="">{categoriesLoading ? 'Loading categories...' : 'Select a category'}</option>
        {categories.map((item) => (
          <option key={item.code} value={item.code}>
            {item.label}
          </option>
        ))}
      </select>
      {categoriesError && (
        <p className="video-metadata-error" role="alert">
          {categoriesError}
        </p>
      )}

      <label htmlFor={`${idPrefix}-tag-input`}>Tags</label>
      <input
        id={`${idPrefix}-tag-input`}
        type="text"
        value={tagInput}
        onChange={(event) => {
          setTagInput(event.target.value);
          setTagError('');
        }}
        onKeyDown={handleTagKeyDown}
        disabled={disabled}
        maxLength={MAX_TAG_LENGTH + 1}
        placeholder="Type a tag and press Enter"
      />
      {tagError && (
        <p className="video-metadata-error" role="alert">
          {tagError}
        </p>
      )}
      {tags.length > 0 && (
        <ul className="video-tag-list" aria-label="Video tags">
          {tags.map((tag, index) => (
            <li className="video-tag" key={`${tag}-${index}`}>
              <span>{tag}</span>
              <button
                type="button"
                aria-label={`Remove tag ${tag}`}
                onClick={() => onTagsChange(tags.filter((_, itemIndex) => itemIndex !== index))}
                disabled={disabled}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
