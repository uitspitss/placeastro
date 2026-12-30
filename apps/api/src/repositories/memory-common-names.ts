import type { CommonName, CommonNames } from './common-names';

export function createMemoryCommonNames(
  initialNames: readonly CommonName[] = [],
): CommonNames {
  let names = [...initialNames];

  return {
    async list() {
      return [...names];
    },

    async findByObjectNumber({ catalogue, catalogueNumber }) {
      return names.find(
        (name) =>
          name.catalogue === catalogue &&
          name.catalogueNumber === catalogueNumber,
      )?.commonName;
    },

    async save(commonName) {
      names = names.filter(
        ({ catalogue, catalogueNumber }) =>
          catalogue !== commonName.catalogue ||
          catalogueNumber !== commonName.catalogueNumber,
      );
      names.push(commonName);
    },
  };
}
