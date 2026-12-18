'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AlertCircle, Calendar, Loader2, PawPrint, X } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import { Gender, Language, PetSpecies } from '@/types';
import {
  PetProfileEntity,
  WeightLog,
  formatDisplayDate,
  formatWeightNumber,
  offsetDaysIso,
  toLocalIsoDate,
  translateSpecies,
} from '@/data/petProfilesData';
import {
  getPetWeightBounds,
  validatePetWeightForSpecies,
} from '@/data/receptionist/petWeightConstraints';
import {
  fetchPetSpecies,
  mapSpeciesViToCode,
  uploadPetAvatarApi,
} from '@/services/animora/petApi';
import {
  BREED_PLACEHOLDERS_BY_SPECIES,
  DEFAULT_SPECIES_PHOTOS,
  FALLBACK_BREEDS_BY_SPECIES,
  STANDARD_PET_SPECIES,
  computeAgeLabels,
  getGenderSelectItems,
  getSpeciesSelectItems,
  preparePetImageForUpload,
} from '../petFormShared';
import { PetPhotoUploadField } from '../PetPhotoUploadField';

interface AddPetModalProps {
  open: boolean;
  lang: Language;
  onOpenChange: (open: boolean) => void;
  onAddNewPet: (
    created: PetProfileEntity,
    initialWeightLog: WeightLog
  ) => void | Promise<void>;
}

function AddPetFormInner({
  lang,
  onCancel,
  onAddNewPet,
}: {
  lang: Language;
  onCancel: () => void;
  onAddNewPet: (
    created: PetProfileEntity,
    initialWeightLog: WeightLog
  ) => void | Promise<void>;
}) {
  const isVi = lang === 'vi';
  const breedDatalistId = useId();
  const todayIso = useMemo(() => toLocalIsoDate(new Date()), []);

  const [newPetName, setNewPetName] = useState('');
  const [newPetSpecies, setNewPetSpecies] = useState<PetSpecies>('Mèo');
  const [newPetBreed, setNewPetBreed] = useState('');
  const [newPetGender, setNewPetGender] = useState<Gender>('Cái');
  const [newPetBirthDate, setNewPetBirthDate] = useState('');
  const [newPetWeight, setNewPetWeight] = useState('');
  const [newPetCoatColor, setNewPetCoatColor] = useState('');
  const [newPetAllergies, setNewPetAllergies] = useState('');
  const [newPetBehavior, setNewPetBehavior] = useState('');
  const [newPetNote, setNewPetNote] = useState('');
  const [newPetNeutered, setNewPetNeutered] = useState(false);

  const [selectedPhotoFile, setSelectedPhotoFile] = useState<File | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitPhase, setSubmitPhase] = useState<'idle' | 'uploading' | 'saving'>('idle');
  const [breedsByCode, setBreedsByCode] = useState<Record<string, string[]>>({});

  const birthDateInputRef = useRef<HTMLInputElement | null>(null);
  const isSubmitting = submitPhase !== 'idle';

  useEffect(() => {
    let active = true;
    fetchPetSpecies()
      .then((list) => {
        if (!active || !Array.isArray(list)) return;
        const next: Record<string, string[]> = {};
        for (const sp of list) {
          const code = String(sp.species_code || '').toUpperCase();
          if (code && Array.isArray(sp.breeds)) {
            next[code] = sp.breeds
              .map((b) => String(b.breed_name || '').trim())
              .filter(Boolean);
          }
        }
        setBreedsByCode(next);
      })
      .catch(() => {
        // Fallback static breed suggestions remain available
      });
    return () => {
      active = false;
    };
  }, []);

  const speciesCode = mapSpeciesViToCode(newPetSpecies);
  const breedSuggestions = useMemo(() => {
    const fromApi = breedsByCode[speciesCode];
    if (fromApi && fromApi.length > 0) return fromApi;
    return [...FALLBACK_BREEDS_BY_SPECIES[newPetSpecies]];
  }, [breedsByCode, newPetSpecies, speciesCode]);

  const weightBounds = useMemo(
    () => getPetWeightBounds(newPetSpecies),
    [newPetSpecies]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setFormError(null);

    const trimmedName = newPetName.trim();
    if (!trimmedName) {
      setFormError(
        isVi
          ? 'Vui lòng nhập tên thú cưng.'
          : 'Please enter your pet name.'
      );
      return;
    }

    if (newPetBirthDate && newPetBirthDate > todayIso) {
      setFormError(
        isVi
          ? 'Ngày sinh không thể lớn hơn ngày hôm nay.'
          : 'Date of birth cannot be in the future.'
      );
      return;
    }

    const cleanedWeight = newPetWeight.replace(/\s*kg$/i, '').trim();
    let parsedWeightKg: number | null = null;
    if (cleanedWeight) {
      const weightCheck = validatePetWeightForSpecies(newPetSpecies, cleanedWeight);
      if (!weightCheck.valid || !weightCheck.weightKg) {
        setFormError(
          isVi
            ? weightCheck.error || 'Cân nặng không hợp lệ.'
            : `Please enter a valid weight for ${translateSpecies(newPetSpecies, 'en')} (${weightBounds.minKg} – ${weightBounds.maxKg} kg).`
        );
        return;
      }
      parsedWeightKg = weightCheck.weightKg;
    }

    let resolvedPhotoUrl = DEFAULT_SPECIES_PHOTOS[newPetSpecies];
    if (selectedPhotoFile) {
      setSubmitPhase('uploading');
      try {
        const payloadBlob = await preparePetImageForUpload(selectedPhotoFile);
        const uploaded = await uploadPetAvatarApi(payloadBlob);
        resolvedPhotoUrl = uploaded.avatar_url || uploaded.url || resolvedPhotoUrl;
      } catch (err) {
        setSubmitPhase('idle');
        setPhotoError(
          err instanceof Error
            ? err.message
            : isVi
              ? 'Không thể tải ảnh lên lúc này. Vui lòng thử lại.'
              : 'Could not upload photo right now. Please try again.'
        );
        return;
      }
    }

    const newId = 'pet-' + Date.now();
    const now = new Date();
    const formattedWeight =
      parsedWeightKg !== null
        ? `${formatWeightNumber(parsedWeightKg, lang)} kg`
        : '';
    const computedAges = newPetBirthDate
      ? computeAgeLabels(newPetBirthDate, 'Chưa rõ tuổi', 'Unknown')
      : { age: 'Chưa rõ tuổi', ageEn: 'Unknown' };
    const trimmedBreed = newPetBreed.trim();
    const trimmedCoat = newPetCoatColor.trim();
    const trimmedAllergies = newPetAllergies.trim();

    const created: PetProfileEntity = {
      id: newId,
      name: trimmedName,
      species: newPetSpecies,
      breed: trimmedBreed || newPetSpecies,
      breedEn: trimmedBreed || translateSpecies(newPetSpecies, 'en'),
      gender: newPetGender,
      birthDate: newPetBirthDate || '',
      age: computedAges.age,
      ageEn: computedAges.ageEn,
      weight: formattedWeight,
      coatColor: trimmedCoat,
      coatColorEn: trimmedCoat,
      allergies: trimmedAllergies || 'Không có',
      allergiesEn: trimmedAllergies || 'None',
      specialBehavior: newPetBehavior.trim() || undefined,
      note: newPetNote.trim() || undefined,
      photo: resolvedPhotoUrl,
      neutered: newPetNeutered,
      vaccinated: false,
      medicalLocked: false,
      customerNotes: [],
      nextCheckupDate: offsetDaysIso(30, now),
      owner: 'Chủ nuôi Animora',
    };

    const initialLog: WeightLog = {
      id: 'w-' + Date.now(),
      pet: newId,
      date: toLocalIsoDate(now),
      kg: parsedWeightKg ?? weightBounds.defaultKg,
    };

    setSubmitPhase('saving');
    try {
      await onAddNewPet(created, initialLog);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : isVi
            ? 'Không thể tạo hồ sơ thú cưng lúc này.'
            : 'Could not create pet profile right now.'
      );
    } finally {
      setSubmitPhase('idle');
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="flex flex-col flex-1 min-h-0"
    >
      <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5 scrollbar-thin">
        {/* Section 1: Pet Photo Upload */}
        <PetPhotoUploadField
          lang={lang}
          species={newPetSpecies}
          currentPhotoUrl={DEFAULT_SPECIES_PHOTOS[newPetSpecies]}
          selectedFile={selectedPhotoFile}
          error={photoError}
          disabled={isSubmitting}
          onSelectFile={(file, validationError) => {
            setPhotoError(validationError || null);
            if (!validationError) {
              setSelectedPhotoFile(file);
            }
          }}
          onResetToDefault={() => {
            setSelectedPhotoFile(null);
            setPhotoError(null);
          }}
        />

        {/* Section 2: Basic Info */}
        <div className="space-y-3.5">
          <div className="flex items-center gap-2">
            <span
              className="text-[11px] font-extrabold uppercase tracking-wider"
              style={{ color: 'var(--primary)' }}
            >
              {isVi ? 'Thông tin cơ bản' : 'Basic information'}
            </span>
            <span
              className="flex-1 h-px"
              style={{ backgroundColor: 'var(--border)' }}
            />
          </div>

          {/* Row 1: Name + Species */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label
                htmlFor="add-pet-name"
                className="text-[13px] font-bold block"
                style={{ color: 'var(--text)' }}
              >
                {isVi ? 'Tên bé' : 'Pet name'}{' '}
                <span style={{ color: 'var(--coral)' }}>*</span>
              </label>
              <input
                id="add-pet-name"
                type="text"
                required
                maxLength={120}
                disabled={isSubmitting}
                data-testid="add-pet-name-input"
                value={newPetName}
                onChange={(e) => {
                  setNewPetName(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder={isVi ? 'VD: Bún, Mochi, Kiki' : 'e.g. Bella, Mochi, Kiki'}
                className="form-input w-full h-[46px]!"
              />
            </div>

            <div className="space-y-1.5">
              <label
                className="text-[13px] font-bold block"
                style={{ color: 'var(--text)' }}
              >
                {isVi ? 'Loài' : 'Species'}{' '}
                <span style={{ color: 'var(--coral)' }}>*</span>
              </label>
              <Select
                value={newPetSpecies}
                disabled={isSubmitting}
                onValueChange={(val) => {
                  if (val !== null) {
                    setNewPetSpecies(val as PetSpecies);
                    if (formError) setFormError(null);
                  }
                }}
                items={getSpeciesSelectItems(lang)}
              >
                <SelectTrigger className="form-input w-full h-[46px]! text-[14px] font-normal cursor-pointer">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-(--surface) border-(--border) text-(--text)">
                  {STANDARD_PET_SPECIES.map((sp) => (
                    <SelectItem key={sp} value={sp}>
                      {translateSpecies(sp, lang)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Row 2: Breed + Gender */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label
                htmlFor="add-pet-breed"
                className="text-[13px] font-bold block"
                style={{ color: 'var(--text)' }}
              >
                {isVi ? 'Giống' : 'Breed'}
              </label>
              <input
                id="add-pet-breed"
                type="text"
                list={breedDatalistId}
                maxLength={120}
                disabled={isSubmitting}
                value={newPetBreed}
                onChange={(e) => setNewPetBreed(e.target.value)}
                placeholder={BREED_PLACEHOLDERS_BY_SPECIES[newPetSpecies][lang]}
                className="form-input w-full h-[46px]!"
              />
              <datalist id={breedDatalistId}>
                {breedSuggestions.map((breed) => (
                  <option key={breed} value={breed} />
                ))}
              </datalist>
            </div>

            <div className="space-y-1.5">
              <label
                className="text-[13px] font-bold block"
                style={{ color: 'var(--text)' }}
              >
                {isVi ? 'Giới tính' : 'Gender'}
              </label>
              <Select
                value={newPetGender}
                disabled={isSubmitting}
                onValueChange={(val) => {
                  if (val !== null) setNewPetGender(val as Gender);
                }}
                items={getGenderSelectItems(lang)}
              >
                <SelectTrigger className="form-input w-full h-[46px]! text-[14px] font-normal cursor-pointer">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-(--surface) border-(--border) text-(--text)">
                  <SelectItem value="Cái">
                    {isVi ? 'Cái' : 'Female'}
                  </SelectItem>
                  <SelectItem value="Đực">
                    {isVi ? 'Đực' : 'Male'}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Row 3: Birth Date + Weight */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label
                className="text-[13px] font-bold block"
                style={{ color: 'var(--text)' }}
              >
                {isVi ? 'Ngày sinh' : 'Date of birth'}
              </label>
              <div className="relative">
                <div
                  onClick={() => {
                    if (isSubmitting) return;
                    const el = birthDateInputRef.current as
                      | (HTMLInputElement & { showPicker?: () => void })
                      | null;
                    el?.showPicker?.();
                    el?.focus();
                  }}
                  className="form-input w-full h-[46px]! flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span
                    className="tabular-nums text-[14px]"
                    style={{
                      color: newPetBirthDate ? 'var(--text)' : 'var(--text-muted)',
                    }}
                  >
                    {newPetBirthDate
                      ? formatDisplayDate(newPetBirthDate, lang)
                      : isVi
                        ? 'Chọn ngày sinh'
                        : 'Select date'}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <Calendar
                      className="w-4 h-4 shrink-0"
                      style={{ color: 'var(--text-muted)' }}
                    />
                  </div>
                </div>
                <input
                  ref={birthDateInputRef}
                  type="date"
                  max={todayIso}
                  disabled={isSubmitting}
                  value={newPetBirthDate}
                  onChange={(e) => {
                    setNewPetBirthDate(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  onClick={(e) => {
                    const el = e.currentTarget as HTMLInputElement & {
                      showPicker?: () => void;
                    };
                    el.showPicker?.();
                  }}
                  className="absolute inset-0 z-10 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                />
                {newPetBirthDate && !isSubmitting && (
                  <button
                    type="button"
                    onClick={(ev) => {
                      ev.stopPropagation();
                      setNewPetBirthDate('');
                    }}
                    aria-label={isVi ? 'Xóa ngày sinh' : 'Clear date'}
                    className="absolute right-9 top-1/2 -translate-y-1/2 z-20 p-1 rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <label
                  htmlFor="add-pet-weight"
                  className="text-[13px] font-bold block"
                  style={{ color: 'var(--text)' }}
                >
                  {isVi ? 'Cân nặng' : 'Weight'}
                </label>
                <span
                  className="text-[11px] font-semibold tabular-nums"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {weightBounds.minKg} – {weightBounds.maxKg} kg
                </span>
              </div>
              <div className="relative">
                <input
                  id="add-pet-weight"
                  type="text"
                  inputMode="decimal"
                  disabled={isSubmitting}
                  value={newPetWeight}
                  onChange={(e) => {
                    setNewPetWeight(e.target.value.replace(/\s*kg$/i, ''));
                    if (formError) setFormError(null);
                  }}
                  placeholder={
                    isVi
                      ? `VD: ${weightBounds.defaultKg}`
                      : `e.g. ${weightBounds.defaultKg}`
                  }
                  className="form-input w-full h-[46px]! pr-10"
                />
                <span
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[13px] font-semibold pointer-events-none"
                  style={{ color: 'var(--text-muted)' }}
                >
                  kg
                </span>
              </div>
            </div>
          </div>

          {/* Row 4: Coat color + Neutered toggle */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
            <div className="space-y-1.5">
              <label
                htmlFor="add-pet-coat"
                className="text-[13px] font-bold block"
                style={{ color: 'var(--text)' }}
              >
                {isVi ? 'Màu lông' : 'Coat color'}
              </label>
              <input
                id="add-pet-coat"
                type="text"
                maxLength={100}
                disabled={isSubmitting}
                value={newPetCoatColor}
                onChange={(e) => setNewPetCoatColor(e.target.value)}
                placeholder={
                  isVi ? 'VD: Trắng kem, tam thể...' : 'e.g. Cream white, tabby...'
                }
                className="form-input w-full h-[46px]!"
              />
            </div>

            <label
              className="h-[46px] px-4 rounded-[14px] border flex items-center gap-2.5 cursor-pointer select-none transition-colors hover:bg-[var(--surface-2)]/50"
              style={{
                backgroundColor: newPetNeutered
                  ? 'color-mix(in srgb, var(--primary) 8%, var(--bg))'
                  : 'var(--bg)',
                borderColor: newPetNeutered ? 'var(--primary)' : 'var(--border)',
              }}
            >
              <Checkbox
                disabled={isSubmitting}
                checked={newPetNeutered}
                onCheckedChange={(checked) => setNewPetNeutered(Boolean(checked))}
                className="cursor-pointer data-checked:bg-(--primary) data-checked:border-(--primary) data-checked:text-(--on-primary)"
              />
              <span
                className="text-[13.5px] font-bold"
                style={{ color: 'var(--text)' }}
              >
                {isVi ? 'Đã triệt sản' : 'Spayed / Neutered'}
              </span>
            </label>
          </div>
        </div>

        {/* Section 3: Health & Safety Notes */}
        <div className="space-y-3.5">
          <div className="flex items-center gap-2">
            <span
              className="text-[11px] font-extrabold uppercase tracking-wider"
              style={{ color: 'var(--primary)' }}
            >
              {isVi ? 'Sức khỏe & lưu ý chăm sóc' : 'Health & care notes'}
            </span>
            <span
              className="flex-1 h-px"
              style={{ backgroundColor: 'var(--border)' }}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label
                htmlFor="add-pet-allergies"
                className="text-[13px] font-bold block"
                style={{ color: 'var(--text)' }}
              >
                {isVi ? 'Dị ứng (nếu có)' : 'Allergies (if any)'}
              </label>
              <input
                id="add-pet-allergies"
                type="text"
                disabled={isSubmitting}
                value={newPetAllergies}
                onChange={(e) => setNewPetAllergies(e.target.value)}
                placeholder={isVi ? 'VD: Thịt gà, hải sản...' : 'e.g. Chicken, seafood...'}
                className="form-input w-full h-[46px]!"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="add-pet-behavior"
                className="text-[13px] font-bold block"
                style={{ color: 'var(--text)' }}
              >
                {isVi ? 'Hành vi & lưu ý an toàn' : 'Behavior & safety'}
              </label>
              <input
                id="add-pet-behavior"
                type="text"
                disabled={isSubmitting}
                value={newPetBehavior}
                onChange={(e) => setNewPetBehavior(e.target.value)}
                placeholder={
                  isVi
                    ? 'VD: Nhát người lạ, nhạy cảm tai...'
                    : 'e.g. Shy, sensitive ears...'
                }
                className="form-input w-full h-[46px]!"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="add-pet-notes"
                className="text-[13px] font-bold block"
                style={{ color: 'var(--text)' }}
              >
                {isVi ? 'Ghi chú thêm cho Bác sĩ' : 'Additional notes for Vet'}
              </label>
              <span
                className="text-[12px] font-semibold tabular-nums"
                style={{ color: 'var(--text-muted)' }}
              >
                {newPetNote.length}/300
              </span>
            </div>
            <Textarea
              id="add-pet-notes"
              rows={2}
              disabled={isSubmitting}
              value={newPetNote}
              onChange={(e) => setNewPetNote(e.target.value.slice(0, 300))}
              placeholder={
                isVi
                  ? 'VD: Thói quen ăn uống, tiền sử bệnh hoặc lưu ý chăm sóc đặc biệt...'
                  : 'e.g. Diet habits, medical history, or special care instructions...'
              }
              className="w-full p-3.5 rounded-[14px] border text-[14px] leading-relaxed focus-visible:outline-2 focus-visible:outline-[#FF7F6B] resize-none"
              style={{
                backgroundColor: 'var(--bg)',
                borderColor: 'var(--border)',
                color: 'var(--text)',
              }}
            />
          </div>
        </div>

        {formError && (
          <div
            role="alert"
            className="p-3 rounded-2xl border flex items-start gap-2 text-[13px] font-semibold"
            style={{
              backgroundColor: 'rgba(217, 83, 79, 0.08)',
              borderColor: 'rgba(217, 83, 79, 0.35)',
              color: '#B42318',
            }}
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{formError}</span>
          </div>
        )}
      </div>

      {/* Sticky Footer */}
      <div
        className="px-6 py-4 border-t flex items-center justify-end gap-3 shrink-0"
        style={{
          borderColor: 'var(--border)',
          backgroundColor: 'var(--surface)',
        }}
      >
        <button
          type="button"
          disabled={isSubmitting}
          onClick={onCancel}
          className="btn-secondary px-5 py-2.5 text-[14px] font-bold cursor-pointer disabled:opacity-50"
        >
          {isVi ? 'Hủy' : 'Cancel'}
        </button>
        <button
          type="submit"
          disabled={isSubmitting}
          data-testid="add-pet-submit-btn"
          className="btn-primary px-6 py-2.5 text-[14px] font-bold shadow-md inline-flex items-center gap-2 cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed"
        >
          {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
          <span>
            {submitPhase === 'uploading'
              ? isVi
                ? 'Đang tải ảnh...'
                : 'Uploading photo...'
              : submitPhase === 'saving'
                ? isVi
                  ? 'Đang lưu...'
                  : 'Saving...'
                : isVi
                  ? 'Thêm bé mới'
                  : 'Add new pet'}
          </span>
        </button>
      </div>
    </form>
  );
}

export const AddPetModal = ({
  open,
  lang,
  onOpenChange,
  onAddNewPet,
}: AddPetModalProps) => {
  const isVi = lang === 'vi';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        aria-label={isVi ? 'Thêm bé mới' : 'Add new pet'}
        className="animora-card sm:max-w-[560px] p-0 gap-0 max-h-[92vh] flex flex-col overflow-hidden"
      >
        {/* Fixed Modal Header */}
        <div
          className="px-6 pt-5 pb-4 border-b flex items-start justify-between gap-3 shrink-0"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex items-start gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 mt-0.5"
              style={{
                backgroundColor: 'var(--surface-2)',
                color: 'var(--primary)',
              }}
            >
              <PawPrint className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <DialogTitle
                className="font-heading text-[22px] font-extrabold leading-tight"
                style={{ color: 'var(--text)' }}
              >
                {isVi ? 'Thêm hồ sơ thú cưng mới' : 'Add new pet profile'}
              </DialogTitle>
              <DialogDescription
                className="text-[13px] mt-1 leading-snug"
                style={{ color: 'var(--text-muted)' }}
              >
                {isVi
                  ? 'Thêm ảnh và thông tin cơ bản để theo dõi sổ sức khỏe & đặt lịch nhanh.'
                  : 'Add a photo and basic details to track health records & book faster.'}
              </DialogDescription>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label={isVi ? 'Đóng' : 'Close'}
            className="p-2 rounded-full hover:bg-[var(--surface-2)] cursor-pointer shrink-0 transition-colors"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {open && (
          <AddPetFormInner
            lang={lang}
            onCancel={() => onOpenChange(false)}
            onAddNewPet={onAddNewPet}
          />
        )}
      </DialogContent>
    </Dialog>
  );
};
