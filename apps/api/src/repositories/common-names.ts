import type { ObjectNumber } from '@placeastro/shared';

export type CommonName = ObjectNumber & { commonName: string };

/** 通称の保存先。保存先の障害は値にせず reject する */
export type CommonNames = {
  /** 順序は決めない */
  list(): Promise<CommonName[]>;
  findByObjectNumber(
    objectNumber: Pick<ObjectNumber, 'catalogue' | 'catalogueNumber'>,
  ): Promise<string | undefined>;
  /** 同じ天体の番号の通称があれば上書きする */
  save(commonName: CommonName): Promise<void>;
};
