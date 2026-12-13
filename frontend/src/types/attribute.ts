export type AttributeType = 'TEXT' | 'NUMBER' | 'BOOLEAN' | 'DICTIONARY';

export interface AttributeDefinition {
    code: string;
    name: string;
    type: AttributeType;
    multiValued: boolean;
    dictionaryId: number | null;
}
