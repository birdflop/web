import { getClassObject } from '@luminescent/ui-qwik';
import {
  $,
  ClassList,
  component$,
  type QRL,
  Slot,
  useContext,
} from '@qwik.dev/core';
import Clipboard from 'lucide-icons-qwik/icons/Clipboard';
import Copy from 'lucide-icons-qwik/icons/Copy';
import { inlineTranslate } from 'qwik-speak';
import { Notification, NotificationContext } from '~/util/Notification';

export default component$<{
  hidden?: boolean;
  value: string;
  compact?: boolean;
  /** Tooltip of the compact button. */
  title?: string;
  class?: ClassList;
  /** Runs once the value is on the clipboard. */
  onCopy$?: QRL<() => void>;
}>(
  ({
    hidden,
    value,
    compact,
    title = 'Copy IP',
    class: className,
    onCopy$,
  }) => {
    const t = inlineTranslate();
    const copiedTitle = t('nav.copied.title@@Copied to clipboard!');
    const copiedDescription = t(
      'nav.copied.description@@The text has been copied to your clipboard successfully.'
    );
    const copyFailedTitle = t('nav.copyFailed@@Failed to copy to clipboard!');

    const notifications = useContext(NotificationContext);

    // Has to be a QRL: a plain function is dropped from server-rendered HTML.
    const onClick = $(async () => {
      const notification = new Notification();
      try {
        await navigator.clipboard.writeText(value);
      } catch (err) {
        notifications.push(
          notification
            .setTitle(copyFailedTitle)
            .setDescription(err instanceof Error ? err.message : String(err))
            .setBgColor('lum-grad-bg-red/50')
            .setPersist(true)
            .toJSON()
        );
        return;
      }
      notifications.push(
        notification
          .setTitle(copiedTitle)
          .setDescription(copiedDescription)
          .setBgColor('lum-grad-bg-green/50')
          .toJSON()
      );
      await onCopy$?.();
    });

    if (compact) {
      return (
        <button
          class={{
            'flex items-center gap-1': true,
            ...getClassObject(className),
          }}
          title={title}
          onClick$={onClick}
        >
          <Copy size={12} class="shrink-0" />
          {value}
        </button>
      );
    }

    return (
      <div
        class={{
          'flex flex-col gap-2 transition-all duration-200 sm:pointer-events-auto sm:max-h-full sm:opacity-100': true,
          'pointer-events-none max-h-0 opacity-0': hidden,
          'pointer-events-auto max-h-62.5 opacity-100': !hidden,
        }}
        id="outputcontainer"
      >
        <div class="flex flex-wrap items-center gap-2">
          <label
            for="output"
            class="flex flex-1 items-center gap-2 font-semibold"
          >
            <Clipboard />
            {t('rgb.output.title@@Output')}
          </label>
          <Slot name="label" />
        </div>
        <textarea
          id="output"
          readOnly
          class={{
            'lum-input w-full whitespace-pre-wrap': true,
            ...getClassObject(className),
          }}
          value={value}
          onClick$={onClick}
        />
      </div>
    );
  }
);
