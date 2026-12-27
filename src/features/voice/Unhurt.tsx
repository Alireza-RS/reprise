import { Lines, useFarsi } from '../../ui/farsi';

/** Said where singing begins, and wherever a voice is taken to its edges. */
export function Unhurt() {
  return (
    <div class="unhurt" data-testid="unhurt">
      {useFarsi() ? (
        <Lines
          of={[
            'خواندن نباید درد داشته باشد. اگر گلویت سوخت یا صدایت گرفت، همان‌جا بس کن. فردا هم روز خداست.',
            'Singing should never hurt. If your throat burns or your voice goes hoarse, stop right there. Tomorrow is a day too.',
          ]}
        />
      ) : (
        <p class="small muted">
          Singing should never hurt. Stop if your throat aches or your voice goes hoarse. A teacher
          can check your technique in person, and this app cannot.
        </p>
      )}
    </div>
  );
}
