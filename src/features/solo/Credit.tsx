// Who sings in a recording that the app has brought, and whose it is.

import { isHis } from '../../engine/solo/his';
import { LICENCE, MOTAMEDI, siteOf, type Daramad } from './daramad';

/** Wherever Mohammad Motamedi is heard: his name, and the way to his own site. */
export const His = () => {
  const site = (name: string) => (
    <a href={MOTAMEDI.site} target="_blank" rel="noopener noreferrer">
      {name}
    </a>
  );
  return (
    <p class="credit" data-testid="his-name">
      <span class="fa">
        با صدای {site(MOTAMEDI.name[0])}، از آلبوم «مناجات» که استفاده ازش رو برای همه آزاد گذاشته
      </span>
      <span class="cap" lang="en" dir="ltr">
        Sung by {site(MOTAMEDI.name[1])}, from his album Monajat, which he lets everybody use
      </span>
    </p>
  );
};

/** What has to stand with a recording of the learner's, where the app has fetched it. */
export function Credit({ of: one }: { of: Daramad | undefined }) {
  if (!one || one.isOwn) return null;
  if (isHis(one.from)) return <His />;
  return (
    <p class="credit">
      <span class="cap" lang="en" dir="ltr">
        Recorded at the{' '}
        <a href={siteOf(one)} target="_blank" rel="noopener noreferrer">
          KUG Graz
        </a>
        ,{' '}
        <a href={LICENCE} target="_blank" rel="noopener noreferrer">
          CC BY-NC-ND 4.0
        </a>
      </span>
    </p>
  );
}
