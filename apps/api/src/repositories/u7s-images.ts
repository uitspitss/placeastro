import type { ObjectNumber } from '@placeastro/shared';

export type U7sImage = ObjectNumber & {
  objectKey: string;
  /** UTC の `YYYY-MM-DD HH:MM:SS`。差し替えると、差し替えた日時になる */
  registeredAt: string;
};

/** U7S の保存先。保存先の障害は値にせず reject する */
export type U7sImages = {
  /** 登録の新しい順。登録日時は秒単位で、同じ秒のものの順序は決めない */
  list(): Promise<U7sImage[]>;
  findByObjectNumber(objectNumber: ObjectNumber): Promise<U7sImage | undefined>;
  /** 同じ天体の番号の画像があれば差し替える */
  register(image: ObjectNumber & { objectKey: string }): Promise<void>;
};
