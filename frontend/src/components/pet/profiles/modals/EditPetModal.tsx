'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AlertCircle, Calendar, Loader2, Lock, PawPrint, X } from 'lucide-react';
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
  formatDisplayDate,
  formatWeightNumber,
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
  isDefaultSpeciesPhoto,
  normalizePetSpecies,
  preparePetImageForUpload,
  toIsoDateValue,
} from '../petFormShared';
import { PetPhotoUploadField } from '../PetPhotoUploadField';

interface EditPetModalProps {
  open: boolean;
  lang: Language;
  activePet: PetProfileEntity;
  onOpenChange: (open: boolean) => void;
  onSaveEditPet: (updatedPet: PetProfileEntity) => void | Promise<void>;
}

function EditPetFormInner({
  lang,
  activePet,
  onCancel,
  onSaveEditPet,
}: {
  lang: Language;
  activePet: PetProfileEntity;
  onCancel: () => void;
  onSaveEditPet: (updatedPet: PetProfileEntity) => void | Promise<void>;
}) {
  const isVi = lang === 'vi';
  const breedDatalistId = useId();
  const todayIso = useMemo(() => toLocalIsoDate(new Date()), []);
  const isMedicalLocked = Boolean(activePet.medicalLocked);

  const [editName, setEditName] = useState(activePet.name);
  const [editSpecies, setEditSpecies] = useState<PetSpecies>(() =>
    normalizePetSpecies(activePet.species)
  );
  const [editGender, setEditGender] = useState<Gender>(activePet.gender);
  const [editBreed, setEditBreed] = useState(
    lang === 'en' && activePet.breedEn ? activePet.breedEn : activePet.breed
  );
  const [editBirthDate, setEditBirthDate] = useState(
    toIsoDateValue(activePet.birthDate)
  );
  const [editWeightStr, setEditWeightStr] = useState(() => {
    const raw = String(activePet.weight || '').replace(/\s*kg$/i, '').trim();
    return /^\d/.test(raw) ? raw : '';
  });
  const [editCoatColor, setEditCoatColor] = useState(
    lang === 'en' && activePet.coatColorEn ? activePet.coatColorEn : activePet.coatColor || ''
  );
  const [editAllergies, setEditAllergies] = useState(() => {
    const val =
      lang === 'en' && activePet.allergiesEn
        ? activePet.allergiesEn
        : activePet.allergies;
    if (!val || ['không có', 'none'].includes(val.trim().toLowerCase())) return '';
    return val;
  });
  const [editBehavior, setEditBehavior] = useState(activePet.specialBehavior || '');
  const [editNextCheckupDate, setEditNextCheckupDate] = useState(
    toIsoDateValue(activePet.nextCheckupDate)
  );
  const [editNote, setEditNote] = useState(activePet.note || '');
  const [editNeutered, setEditNeutered] = useState(activePet.neutered);

  const [currentPhotoUrl, setCurrentPhotoUrl] = useState(
    activePet.photo || DEFAULT_SPECIES_PHOTOS[normalizePetSpecies(activePet.species)]
  );
  const [selectedPhotoFile, setSelectedPhotoFile] = useState<File | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitPhase, setSubmitPhase] = useState<'idle' | 'uploading' | 'saving'>('idle');
  const [breedsByCode, setBreedsByCode] = useState<Record<string, string[]>>({});

  const birthDateInputRef = useRef<HTMLInputElement | null>(null);
  const checkupDateInputRef = useRef<HTMLInputElement | null>(null);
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
        // Use fallback breeds list
      });
    return () => {
      active = false;
    };
  }, []);

  const speciesCode = mapSpeciesViToCode(editSpecies);
  const breedSuggestions = useMemo(() => {
    const fromApi = breedsByCode[speciesCode];
    if (fromApi && fromApi.length > 0) return fromApi;
    return [...FALLBACK_BREEDS_BY_SPECIES[editSpecies]];
  }, [breedsByCode, editSpecies, speciesCode]);

  const weightBounds = useMemo(
    () => getPetWeightBounds(editSpecies),
    [editSpecies]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setFormError(null);

    const trimmedName = editName.trim();
    if (!trimmedName) {
      setFormError(
        isVi ? 'Vui lòng nhập tên thú cưng.' : 'Please enter your pet name.'
      );
      return;
    }

    if (editBirthDate && editBirthDate > todayIso) {
      setFormError(
        isVi
          ? 'Ngày sinh không thể lớn hơn ngày hôm nay.'
          : 'Date of birth cannot be in the future.'
      );
      return;
    }

    const cleanedWeight = editWeightStr.replace(/\s*kg$/i, '').trim();
    let nextWeight = activePet.weight;
    if (!isMedicalLocked && cleanedWeight) {
      const weightCheck = validatePetWeightForSpecies(editSpecies, cleanedWeight);
      if (!weightCheck.valid || !weightCheck.weightKg) {
        setFormError(
          isVi
            ? weightCheck.error || 'Cân nặng không hợp lệ.'
            : `Please enter a valid weight for ${translateSpecies(editSpecies, 'en')} (${weightBounds.minKg} – ${weightBounds.maxKg} kg).`
        );
        return;
      }
      nextWeight = `${formatWeightNumber(weightCheck.weightKg, lang)} kg`;
    } else if (!isMedicalLocked && !cleanedWeight) {
      nextWeight = '';
    }

    let resolvedPhotoUrl = currentPhotoUrl || DEFAULT_SPECIES_PHOTOS[editSpecies];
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

    const birthChanged =
      editBirthDate !== toIsoDateValue(activePet.birthDate);
    const nextAges = birthChanged
      ? editBirthDate
        ? computeAgeLabels(editBirthDate, activePet.age, activePet.ageEn)
        : { age: 'Chưa rõ tuổi', ageEn: 'Unknown' }
      : { age: activePet.age, ageEn: activePet.ageEn };

    const trimmedAllergies = editAllergies.trim();
    const trimmedCoat = editCoatColor.trim();
    const trimmedBreed = editBreed.trim();

    const updated: PetProfileEntity = {
      ...activePet,
      name: trimmedName,
      species: editSpecies,
      gender: editGender,
      breed: trimmedBreed || activePet.breed,
      breedEn:
        lang === 'en'
          ? trimmedBreed || activePet.breedEn
          : trimmedBreed || activePet.breedEn,
      birthDate: editBirthDate || '',
      age: nextAges.age,
      ageEn: nextAges.ageEn,
      coatColor: trimmedCoat,
      coatColorEn: trimmedCoat,
      photo: resolvedPhotoUrl,
      weight: nextWeight,
      allergies: isMedicalLocked
        ? activePet.allergies
        : trimmedAllergies || 'Không có',
      allergiesEn: isMedicalLocked
        ? activePet.allergiesEn
        : trimmedAllergies || 'None',
      specialBehavior: isMedicalLocked
        ? activePet.specialBehavior
        : editBehavior.trim() || undefined,
      note: editNote.trim() || undefined,
      nextCheckupDate: editNextCheckupDate || activePet.nextCheckupDate,
      neutered: isMedicalLocked ? activePet.neutered : editNeutered,
    };

    setSubmitPhase('saving');
    try {
      await onSaveEditPet(updated);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : isVi
            ? 'Không thể cập nhật thông tin thú cưng.'
            : 'Could not update pet profile.'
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
        {/* Photo Upload (Always editable even when medicalLocked = true) */}
        <PetPhotoUploadField
          lang={lang}
          species={editSpecies}
          currentPhotoUrl={currentPhotoUrl}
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
            setCurrentPhotoUrl(DEFAULT_SPECIES_PHOTOS[editSpecies]);
          }}
        />

        {isMedicalLocked && (
          <div
            data-testid="medical-locked-edit-banner"
            className="p-3 rounded-2xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-100 text-xs flex items-start gap-2"
          >
            <Lock className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              {isVi
                ? '4 trường y tế (Cân nặng, Dị ứng, Hành vi & Triệt sản) đã được Bác sĩ khóa sau lần khám. Bạn vẫn có thể đổi ảnh và thông tin cơ bản của bé.'
                : '4 medical fields (Weight, Allergies, Behavior & Neutered) are locked by your Vet. You can still update the photo and basic info.'}
            </span>
          </div>
        )}

        {/* Section: Basic info */}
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label
                htmlFor="edit-pet-name"
                className="text-[13px] font-bold block"
                style={{ color: 'var(--text)' }}
              >
                {isVi ? 'Tên bé' : 'Pet name'}{' '}
                <span style={{ color: 'var(--coral)' }}>*</span>
              </label>
              <input
                id="edit-pet-name"
                type="text"
                required
                maxLength={120}
                disabled={isSubmitting}
                value={editName}
                onChange={(e) => {
                  setEditName(e.target.value);
                  if (formError) setFormError(null);
                }}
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
                value={editSpecies}
                disabled={isSubmitting}
                onValueChange={(val) => {
                  if (val !== null) {
                    const nextSp = val as PetSpecies;
                    setEditSpecies(nextSp);
                    if (!selectedPhotoFile && isDefaultSpeciesPhoto(currentPhotoUrl)) {
                      setCurrentPhotoUrl(DEFAULT_SPECIES_PHOTOS[nextSp]);
                    }
                  }
                }}
                items={getSpeciesSelectItems(lang)}
              >
                <SelectTrigger className="form-input w-full h-[46px]! text-[14px] font-normal cursor-pointer">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-[var(--surface)] border-[var(--border)] text-[var(--text)]">
                  {STANDARD_PET_SPECIES.map((sp) => (
                    <SelectItem key={sp} value={sp}>
                      {translateSpecies(sp, lang)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label
                htmlFor="edit-pet-breed"
                className="text-[13px] font-bold block"
                style={{ color: 'var(--text)' }}
              >
                {isVi ? 'Giống' : 'Breed'}
              </label>
              <input
                id="edit-pet-breed"
                type="text"
                list={breedDatalistId}
                maxLength={120}
                disabled={isSubmitting}
                value={editBreed}
                onChange={(e) => setEditBreed(e.target.value)}
                placeholder={BREED_PLACEHOLDERS_BY_SPECIES[editSpecies][lang]}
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
                value={editGender}
                disabled={isSubmitting}
                onValueChange={(val) => {
                  if (val !== null) setEditGender(val as Gender);
                }}
                items={getGenderSelectItems(lang)}
              >
                <SelectTrigger className="form-input w-full h-[46px]! text-[14px] font-normal cursor-pointer">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-[var(--surface)] border-[var(--border)] text-[var(--text)]">
                  <SelectItem value="Cái">{isVi ? 'Cái' : 'Female'}</SelectItem>
                  <SelectItem value="Đực">{isVi ? 'Đực' : 'Male'}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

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
                      color: editBirthDate ? 'var(--text)' : 'var(--text-muted)',
                    }}
                  >
                    {editBirthDate
                      ? formatDisplayDate(editBirthDate, lang)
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
                  value={editBirthDate}
                  onChange={(e) => {
                    setEditBirthDate(e.target.value);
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
                {editBirthDate && !isSubmitting && (
                  <button
                    type="button"
                    onClick={(ev) => {
                      ev.stopPropagation();
                      setEditBirthDate('');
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
                  htmlFor="edit-pet-weight"
                  className="text-[13px] font-bold flex items-center gap-1.5"
                  style={{ color: 'var(--text)' }}
                >
                  <span>{isVi ? 'Cân nặng' : 'Weight'}</span>
                  {isMedicalLocked && <Lock className="w-3 h-3 text-amber-600" />}
                </label>
                {!isMedicalLocked && (
                  <span
                    className="text-[11px] font-semibold tabular-nums"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {weightBounds.minKg} – {weightBounds.maxKg} kg
                  </span>
                )}
              </div>
              <div className="relative">
                <input
                  id="edit-pet-weight"
                  type="text"
                  inputMode="decimal"
                  disabled={isMedicalLocked || isSubmitting}
                  value={editWeightStr}
                  onChange={(e) => {
                    setEditWeightStr(e.target.value.replace(/\s*kg$/i, ''));
                    if (formError) setFormError(null);
                  }}
                  placeholder={
                    isVi
                      ? `VD: ${weightBounds.defaultKg}`
                      : `e.g. ${weightBounds.defaultKg}`
                  }
                  className="form-input w-full h-[46px]! pr-10 disabled:opacity-60 disabled:cursor-not-allowed"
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
            <div className="space-y-1.5">
              <label
                htmlFor="edit-pet-coat"
                className="text-[13px] font-bold block"
                style={{ color: 'var(--text)' }}
              >
                {isVi ? 'Màu lông' : 'Coat color'}
              </label>
              <input
                id="edit-pet-coat"
                type="text"
                maxLength={100}
                disabled={isSubmitting}
                value={editCoatColor}
                onChange={(e) => setEditCoatColor(e.target.value)}
                placeholder={
                  isVi ? 'VD: Trắng kem, tam thể...' : 'e.g. Cream white, tabby...'
                }
                className="form-input w-full h-[46px]!"
              />
            </div>

            <label
              className={[
                'h-[46px] px-4 rounded-[14px] border flex items-center gap-2.5 select-none transition-colors',
                isMedicalLocked
                  ? 'opacity-60 cursor-not-allowed'
                  : 'cursor-pointer hover:bg-[var(--surface-2)]/50',
              ].join(' ')}
              style={{
                backgroundColor: editNeutered
                  ? 'color-mix(in srgb, var(--primary) 8%, var(--bg))'
                  : 'var(--bg)',
                borderColor: editNeutered ? 'var(--primary)' : 'var(--border)',
              }}
            >
              <Checkbox
                disabled={isMedicalLocked || isSubmitting}
                checked={editNeutered}
                onCheckedChange={(checked) => {
                  if (!isMedicalLocked) setEditNeutered(Boolean(checked));
                }}
                className="cursor-pointer data-checked:bg-(--primary) data-checked:border-(--primary) data-checked:text-(--on-primary)"
              />
              <span
                className="text-[13.5px] font-bold inline-flex items-center gap-1.5"
                style={{ color: 'var(--text)' }}
              >
                <span>{isVi ? 'Đã triệt sản' : 'Spayed / Neutered'}</span>
                {isMedicalLocked && <Lock className="w-3 h-3 text-amber-600" />}
              </span>
            </label>
          </div>
        </div>

        {/* Section: Health & Safety */}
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
                htmlFor="edit-pet-allergies"
                className="text-[13px] font-bold flex items-center gap-1.5"
                style={{ color: 'var(--text)' }}
              >
                <span>{isVi ? 'Dị ứng' : 'Allergies'}</span>
                {isMedicalLocked && <Lock className="w-3 h-3 text-amber-600" />}
              </label>
              <input
                id="edit-pet-allergies"
                type="text"
                disabled={isMedicalLocked || isSubmitting}
                value={editAllergies}
                onChange={(e) => setEditAllergies(e.target.value)}
                placeholder={isVi ? 'VD: Thịt gà, hải sản...' : 'e.g. Chicken, seafood...'}
                className="form-input w-full h-[46px]! disabled:opacity-60 disabled:cursor-not-allowed"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="edit-pet-behavior"
                className="text-[13px] font-bold flex items-center gap-1.5"
                style={{ color: 'var(--text)' }}
              >
                <span>{isVi ? 'Hành vi & lưu ý' : 'Behavior & safety'}</span>
                {isMedicalLocked && <Lock className="w-3 h-3 text-amber-600" />}
              </label>
              <input
                id="edit-pet-behavior"
                type="text"
                disabled={isMedicalLocked || isSubmitting}
                value={editBehavior}
                onChange={(e) => setEditBehavior(e.target.value)}
                placeholder={isVi ? 'Chưa ghi nhận' : 'None recorded'}
                className="form-input w-full h-[46px]! disabled:opacity-60 disabled:cursor-not-allowed"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              className="text-[13px] font-bold block"
              style={{ color: 'var(--text)' }}
            >
              {isVi ? 'Khám định kỳ tiếp theo' : 'Next checkup'}
            </label>
            <div className="relative">
              <div
                onClick={() => {
                  if (isSubmitting) return;
                  const el = checkupDateInputRef.current as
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
                    color: editNextCheckupDate ? 'var(--text)' : 'var(--text-muted)',
                  }}
                >
                  {editNextCheckupDate
                    ? formatDisplayDate(editNextCheckupDate, lang)
                    : 'dd-mm-yyyy'}
                </span>
                <Calendar
                  className="w-4 h-4 shrink-0"
                  style={{ color: 'var(--text-muted)' }}
                />
              </div>
              <input
                ref={checkupDateInputRef}
                type="date"
                disabled={isSubmitting}
                value={editNextCheckupDate}
                onChange={(e) => setEditNextCheckupDate(e.target.value)}
                onClick={(e) => {
                  const el = e.currentTarget as HTMLInputElement & {
                    showPicker?: () => void;
                  };
                  el.showPicker?.();
                }}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="edit-pet-notes"
                className="text-[13px] font-bold block"
                style={{ color: 'var(--text)' }}
              >
                {isVi ? 'Ghi chú thêm' : 'Additional notes'}
              </label>
              <span
                className="text-[12px] font-semibold tabular-nums"
                style={{ color: 'var(--text-muted)' }}
              >
                {editNote.length}/300
              </span>
            </div>
            <Textarea
              id="edit-pet-notes"
              rows={2}
              disabled={isSubmitting}
              value={editNote}
              onChange={(e) => setEditNote(e.target.value.slice(0, 300))}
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
          data-testid="edit-pet-submit-btn"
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
                  ? 'Lưu thay đổi'
                  : 'Save changes'}
          </span>
        </button>
      </div>
    </form>
  );
}

export const EditPetModal = ({
  open,
  lang,
  activePet,
  onOpenChange,
  onSaveEditPet,
}: EditPetModalProps) => {
  const isVi = lang === 'vi';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        aria-label={isVi ? 'Sửa thông tin thú cưng' : 'Edit pet info'}
        className="animora-card sm:max-w-[560px] p-0 gap-0 max-h-[92vh] flex flex-col overflow-hidden"
      >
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
                className="font-heading text-[22px] font-extrabold leading-tight truncate"
                style={{ color: 'var(--text)' }}
              >
                {isVi
                  ? `Sửa thông tin — ${activePet.name}`
                  : `Edit info — ${activePet.name}`}
              </DialogTitle>
              <DialogDescription
                className="text-[13px] mt-1 leading-snug"
                style={{ color: 'var(--text-muted)' }}
              >
                {isVi
                  ? 'Cập nhật ảnh đại diện hoặc thông tin hồ sơ của thú cưng.'
                  : 'Update profile photo or details for your pet.'}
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
          <EditPetFormInner
            key={activePet.id}
            lang={lang}
            activePet={activePet}
            onCancel={() => onOpenChange(false)}
            onSaveEditPet={onSaveEditPet}
          />
        )}
      </DialogContent>
    </Dialog>
  );
};
