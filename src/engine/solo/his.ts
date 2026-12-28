// What Mohammad Motamedi sings (see borrowed/motamedi) is fetched when it is
// wanted, among the files of the instruments (see build/instruments.ts).

/** What his files are called there, before the name of the piece. */
export const HIS = 'motamedi-';

/** Whether a file, or a recording of the learner's that was fetched as one, is his. */
export const isHis = (file: string | undefined): boolean => !!file?.startsWith(HIS);
