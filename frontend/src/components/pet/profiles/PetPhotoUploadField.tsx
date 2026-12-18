/* eslint-disable @next/next/no-img-element */
'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, ImagePlus, RotateCcw, Upload } from 'lucide-react';
import type { Language, PetSpecies } from '@/types';
import {
  DEFAULT_SPECIES_PHOTOS,
  isDefaultSpeciesPhoto,
  validatePetImageFile,
} from './petFormShared';

interface PetPhotoUploadFieldProps {
  lang: Language;
  species: PetSpecies;
  /** Currently saved/default photo URL */
  currentPhotoUrl: string;
  /** Newly picked local File waiting for upload */
  selectedFile: File | null;
  /** Error text from parent or local validation */
  error?: string | null;
  disabled?: boolean;
  onSelectFile: (file: File | null, validationError?: string | null) => void;
  onResetToDefault: () => void;
}

export function PetPhotoUploadField({
  lang,
  species,
  currentPhotoUrl,
  selectedFile,
  error,
  disabled = false,
  onSelectFile,
  onResetToDefault,
}: PetPhotoUploadFieldProps) {
  const isVi = lang === 'vi';
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const previewUrl = useMemo(() => {
    if (!selectedFile) return null;
    return URL.createObjectURL(selectedFile);
  }, [selectedFile]);

  useEffect(() => {
    if (!previewUrl) return;
    return () => {
      URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const displayedPhoto =
    previewUrl || currentPhotoUrl || DEFAULT_SPECIES_PHOTOS[species];
  const hasCustomPhoto =
    Boolean(selectedFile) || !isDefaultSpeciesPhoto(currentPhotoUrl);

  const handleFileCandidate = (file?: File | null) => {
    if (!file || disabled) return;
    const check = validatePetImageFile(file, lang);
    if (!check.valid) {
      onSelectFile(null, check.error || null);
      return;
    }
    onSelectFile(file, null);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    handleFileCandidate(file);
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (disabled) return;
    const file = e.dataTransfer.files?.[0];
    handleFileCandidate(file);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const triggerFilePicker = () => {
    if (!disabled) {
      inputRef.current?.click();
    }
  };

  const fileSizeLabel = selectedFile
    ? selectedFile.size >= 1024 * 1024
      ? `${(selectedFile.size / (1024 * 1024)).toFixed(1)} MB`
      : `${Math.max(1, Math.round(selectedFile.size / 1024))} KB`
    : null;

  return (
    <div className="space-y-1.5">
      <input
        ref={inputRef}
        type="file"
        data-testid="pet-photo-file-input"
        accept="image/jpeg,image/png,image/webp,image/gif"
        disabled={disabled}
        onChange={handleInputChange}
        className="hidden"
      />

      <div
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        className="rounded-2xl border-2 border-dashed p-3.5 sm:p-4 transition-all"
        style={{
          backgroundColor: isDragging
            ? 'color-mix(in srgb, var(--coral) 10%, var(--bg))'
            : 'var(--bg)',
          borderColor: error
            ? '#D9534F'
            : isDragging
              ? 'var(--coral)'
              : 'var(--border)',
        }}
      >
        <div className="flex flex-col sm:flex-row items-center gap-4">
          {/* Circular Preview Avatar + Camera Badge */}
          <button
            type="button"
            onClick={triggerFilePicker}
            disabled={disabled}
            aria-label={isVi ? 'Chọn ảnh thú cưng từ máy' : 'Choose pet photo from device'}
            className="relative group shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7F6B] cursor-pointer disabled:cursor-not-allowed"
          >
            <div
              className="w-[84px] h-[84px] rounded-full overflow-hidden border-[3px] shadow-sm transition-transform group-hover:scale-[1.03]"
              style={{
                borderColor: hasCustomPhoto ? 'var(--coral)' : 'var(--border)',
                backgroundColor: 'var(--surface)',
              }}
            >
              <img
                src={displayedPhoto}
                alt={isVi ? 'Ảnh đại diện thú cưng' : 'Pet avatar preview'}
                className="w-full h-full object-cover"
                onError={(e) => {
                  e.currentTarget.src = DEFAULT_SPECIES_PHOTOS[species];
                }}
              />
            </div>
            <span
              className="absolute -bottom-0.5 -right-0.5 w-8 h-8 rounded-full flex items-center justify-center shadow-md border-2 transition-transform group-hover:scale-105"
              style={{
                backgroundColor: 'var(--primary)',
                color: 'var(--on-primary)',
                borderColor: 'var(--surface)',
              }}
            >
              <Camera className="w-3.5 h-3.5" />
            </span>
          </button>

          {/* Upload Prompt & Controls */}
          <div className="flex-1 min-w-0 text-center sm:text-left space-y-2">
            <div>
              <p
                className="text-[13.5px] font-extrabold leading-snug"
                style={{ color: 'var(--text)' }}
              >
                {isVi ? 'Ảnh đại diện thú cưng' : 'Pet profile photo'}
              </p>
              <p
                className="text-[12px] leading-snug mt-0.5"
                style={{ color: 'var(--text-muted)' }}
              >
                {selectedFile ? (
                  <span className="inline-flex items-center gap-1.5 flex-wrap justify-center sm:justify-start">
                    <span
                      className="font-bold truncate max-w-[200px]"
                      style={{ color: 'var(--primary)' }}
                    >
                      {selectedFile.name}
                    </span>
                    {fileSizeLabel && (
                      <span className="tabular-nums opacity-80">({fileSizeLabel})</span>
                    )}
                  </span>
                ) : isVi ? (
                  'Kéo thả hoặc chọn ảnh từ máy (JPG, PNG, WEBP · Tối đa 5MB)'
                ) : (
                  'Drag & drop or pick from device (JPG, PNG, WEBP · Max 5MB)'
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <button
                type="button"
                data-testid="pet-photo-upload-btn"
                disabled={disabled}
                onClick={triggerFilePicker}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[12.5px] font-bold border transition-colors cursor-pointer hover:bg-[var(--surface-2)] disabled:opacity-50 disabled:cursor-not-allowed"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--primary)',
                  color: 'var(--primary)',
                }}
              >
                {hasCustomPhoto ? (
                  <Upload className="w-3.5 h-3.5" />
                ) : (
                  <ImagePlus className="w-3.5 h-3.5" />
                )}
                <span>
                  {hasCustomPhoto
                    ? isVi
                      ? 'Đổi ảnh từ máy'
                      : 'Change photo'
                    : isVi
                      ? 'Tải ảnh từ máy'
                      : 'Upload from device'}
                </span>
              </button>

              {hasCustomPhoto && (
                <button
                  type="button"
                  data-testid="pet-photo-reset-btn"
                  disabled={disabled}
                  onClick={onResetToDefault}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[12px] font-bold border transition-colors cursor-pointer hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-50"
                  style={{
                    borderColor: 'var(--border)',
                    color: 'var(--text-muted)',
                  }}
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>{isVi ? 'Ảnh mặc định' : 'Use default'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="text-[12px] font-semibold px-1"
          style={{ color: '#D9534F' }}
        >
          {error}
        </p>
      )}
    </div>
  );
}
