import { component$, type Signal, useContext, useSignal } from '@qwik.dev/core';
import { inlineTranslate } from 'qwik-speak';
import Loader2 from 'lucide-icons-qwik/icons/Loader2';
import Save from 'lucide-icons-qwik/icons/Save';
import Trash from 'lucide-icons-qwik/icons/Trash';
import { useSession } from '~/routes/plugin@auth';
import {
  privatePresetsContext,
  savedPresetsContext,
} from '~/routes/resources/rgb/presets';
import { Notification, NotificationContext } from '~/util/Notification';
import { savePreset, setUserData, unsavePreset } from '~/util/dataUtils';
import type { PresetPartial } from '~/util/db';

interface PresetSaveButtonProps {
  preset: PresetPartial;
  compact?: boolean;
  count?: Signal<number>;
}

export default component$<PresetSaveButtonProps>(
  ({ preset, compact, count }) => {
    const privatePresets = useContext(privatePresetsContext);
    const savedPresets = useContext(savedPresetsContext);
    const t = inlineTranslate();
    const failed = t('rgb.presets.saveFailed@@Failed to update saved presets.');
    const notifications = useContext(NotificationContext);
    const signedIn = !!useSession().value?.user?.id;
    const isLoading = useSignal(false);
    const lastCount = useSignal<number>();
    const saves = count ?? lastCount;

    // Account saves are keyed by public ID. A private copy with identical
    // settings must not cause a public preset to be removed or counted twice.
    const local = !signedIn || preset.id == null;
    const existing = local
      ? privatePresets.value.find(
          (p) => JSON.stringify(p) === JSON.stringify(preset.preset)
        )
      : savedPresets.value.find((p) => p.id === preset.id)?.preset;
    const saved = !!existing;

    const label = saved
      ? t('rgb.presets.remove@@Remove')
      : t('rgb.presets.save@@Save');

    return (
      <button
        class={{
          'lum-btn text-sm': true,
          'lum-bg-transparent rounded-lum-2 lum-btn-p-1': compact,
          'lum-grad-bg-green hover:bg-green': !compact && !saved,
          'lum-grad-bg-red hover:bg-red': !compact && saved,
        }}
        aria-label={label}
        disabled={isLoading.value}
        onClick$={async () => {
          if (isLoading.value) return;
          isLoading.value = true;
          try {
            if (local) {
              const next = saved
                ? privatePresets.value.filter((p) => p !== existing)
                : [...privatePresets.value, preset.preset];
              if (signedIn && !(await setUserData({ privatePresets: next })))
                throw new Error(failed);
              localStorage.setItem('privatePresets', JSON.stringify(next));
              privatePresets.value = next;
            } else if (preset.id != null) {
              const result = saved
                ? await unsavePreset(preset.id)
                : await savePreset(preset.id);
              if (!result.success) throw new Error(result.error);
              saves.value = result.saves;
            }

            if (preset.id != null) {
              const others = savedPresets.value.filter(
                (p) => p.id !== preset.id
              );
              savedPresets.value = saved ? others : [...others, preset];
            }
          } catch {
            notifications.push(
              new Notification()
                .setTitle(failed)
                .setBgColor('lum-grad-bg-red/50')
                .toJSON()
            );
          } finally {
            isLoading.value = false;
          }
        }}
      >
        {isLoading.value ? (
          <Loader2 size={12} class="animate-spin" />
        ) : (
          (saves.value ?? preset.saves)
        )}
        {saved ? (
          <Trash size={20} class={compact ? 'text-red-300' : undefined} />
        ) : (
          <Save size={20} class={compact ? 'text-green-300' : undefined} />
        )}
        {!compact && label}
      </button>
    );
  }
);
