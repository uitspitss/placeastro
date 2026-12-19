import type {
  Catalogue,
  CreatePlaceImageSchemaType,
  ObjectNumber,
} from '@placeastro/shared';

export type PlaceImage = {
  id: string;
  url: string;
  credits: string;
  sourceUrl: string;
  catalogue: Catalogue;
  catalogueNumber: string;
  /** UTC の `YYYY-MM-DD HH:MM:SS`。更新日時と削除日時も同じ */
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
};

export type NewPlaceImage = CreatePlaceImageSchemaType & { url: string };

/** 画像カタログの保存先。保存先の障害は値にせず reject する */
export type ImageCatalogue = {
  /** 登録の新しい順。登録日時は秒単位で、同じ秒のものの順序は決めない */
  list(): Promise<PlaceImage[]>;
  findByObjectNumber(
    objectNumber: ObjectNumber,
  ): Promise<PlaceImage | undefined>;
  register(image: NewPlaceImage): Promise<void>;
};
