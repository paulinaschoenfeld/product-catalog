import { capitalizeFirst } from '../../../shared/utils/presentation';
import { get, set } from 'react-hook-form';
import type { FieldErrors, FieldPath, Resolver } from 'react-hook-form';
import type { ProductFormModel } from '../types/form';
import { validateForm } from './form';

export interface ServerIssue {
    path: string;
    message: string;
    value: string;
    attributeCode?: string;
    valueIndex?: number;
}

const issueValue = (model: ProductFormModel, path: string) =>
    JSON.stringify(
        get(model, path.startsWith('attributes.') ? path.replace(/\.value$/, '') : path),
    );

export const serverIssue = (
    path: string,
    message: string,
    model: ProductFormModel,
): ServerIssue => {
    const attribute = /^attributes\.(\d+)\.values\.(\d+)\.value$/.exec(path);
    return {
        path,
        message,
        value: issueValue(model, path),
        attributeCode: attribute
            ? model.attributes[Number(attribute[1])].definition.code
            : undefined,
        valueIndex: attribute ? Number(attribute[2]) : undefined,
    };
};

// Persist server errors until the corresponding input changes, including across category reordering.
export const createProductResolver =
    (server: { current: ServerIssue[] }): Resolver<ProductFormModel> =>
    (model) => {
        const errors: FieldErrors<ProductFormModel> = {};
        Object.entries(validateForm(model)).forEach(([path, message]) =>
            set(errors, path, { type: 'validate', message }),
        );
        server.current = server.current.filter((issue) => {
            const index =
                issue.attributeCode === undefined
                    ? -1
                    : model.attributes.findIndex((a) => a.definition.code === issue.attributeCode);
            let valueIndex = issue.valueIndex;
            if (
                index >= 0 &&
                valueIndex !== undefined &&
                JSON.stringify(model.attributes[index].values[valueIndex]) !== issue.value
            ) {
                valueIndex = model.attributes[index].values.findIndex(
                    (value) => JSON.stringify(value) === issue.value,
                );
                if (valueIndex < 0) return false;
            }
            const path =
                issue.attributeCode === undefined
                    ? issue.path
                    : `attributes.${index}.values.${valueIndex}.value`;
            if (
                (issue.attributeCode !== undefined && index < 0) ||
                issueValue(model, path) !== issue.value
            )
                return false;
            set(errors, path, { type: 'server', message: issue.message });
            return true;
        });
        return Object.keys(errors).length ? { values: {}, errors } : { values: model, errors: {} };
    };

export interface FormIssue {
    path: FieldPath<ProductFormModel>;
    label: string;
    message: string;
    type: string;
}
export const formIssues = (
    errors: FieldErrors<ProductFormModel>,
    model: ProductFormModel,
): FormIssue[] => {
    const result: FormIssue[] = [];
    const visit = (node: unknown, path: string) => {
        if (!node || typeof node !== 'object') return;
        if ('message' in node && typeof node.message === 'string') {
            const match = /^attributes\.(\d+)\.values\.(\d+)/.exec(path);
            const label = match
                ? `${capitalizeFirst(model.attributes[Number(match[1])]?.definition.name ?? 'Attribute')} (value ${Number(match[2]) + 1})`
                : ({
                      name: 'Product name',
                      ean: 'EAN',
                      categoryId: 'Category',
                      status: 'Status',
                      version: 'Version',
                  }[path] ?? path);
            result.push({
                path: path as FieldPath<ProductFormModel>,
                label,
                message: node.message,
                type: 'type' in node ? String(node.type) : 'validate',
            });
            return;
        }
        Object.entries(node).forEach(([key, value]) => {
            if (key !== 'ref') visit(value, path ? `${path}.${key}` : key);
        });
    };
    visit(errors, '');
    return result;
};

export const showFieldError = (
    path: string,
    type: string | undefined,
    touched: unknown,
    submitted: boolean,
    status: string,
) =>
    type === 'server' ||
    submitted ||
    !!get(touched, path) ||
    (status === 'ACTIVE' && path.startsWith('attributes.'));
