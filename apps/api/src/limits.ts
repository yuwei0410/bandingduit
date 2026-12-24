import { GraphQLError, Kind, type SelectionSetNode, type ValidationRule } from 'graphql';

// The API is public and runs on a small free server, so one request must stay small.
// The longest guide, 8,000 characters of up to 3 bytes, still fits.
export const MAX_BODY_BYTES = 32_000;
export const MAX_SELECTIONS = 300;

/** Counts what a query asks for, expanding fragments each time they are used. */
export const limitSelections: ValidationRule = (context) => {
  let count = 0;
  const open = new Set<string>(); // fragments being expanded, to stop loops

  const walk = (selectionSet: SelectionSetNode) => {
    for (const selection of selectionSet.selections) {
      if (++count > MAX_SELECTIONS) return;
      if (selection.kind === Kind.FRAGMENT_SPREAD) {
        const name = selection.name.value;
        const fragment = context.getFragment(name);
        if (!fragment || open.has(name)) continue;
        open.add(name);
        walk(fragment.selectionSet);
        open.delete(name);
      } else if (selection.selectionSet) {
        walk(selection.selectionSet);
      }
    }
  };

  return {
    OperationDefinition(node) {
      count = 0;
      walk(node.selectionSet);
      if (count > MAX_SELECTIONS) {
        context.reportError(
          new GraphQLError(`This query asks for too many fields (limit ${MAX_SELECTIONS}).`),
        );
      }
      return false;
    },
  };
};
