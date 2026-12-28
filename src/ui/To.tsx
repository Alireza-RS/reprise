import { href } from '../app/router';
import { nameOf, type Door } from '../content/places';

/** A link to a part of the app, by the name that stands on its door. */
export const To = ({ at }: { at: Door }) => <a href={href(at)}>{nameOf(at)}</a>;
