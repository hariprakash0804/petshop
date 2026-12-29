import { ValidationContext, ASTVisitor, Kind } from 'graphql';
import { GraphQLError } from 'graphql';

const MAX_QUERY_DEPTH = 8;
const MAX_FIELD_COUNT = 150;

/**
 * GraphQL validation rule enforcing maximum query depth and field count
 * to mitigate nested query DoS and resource exhaustion attacks.
 */
export function createQueryComplexityRule() {
  return function queryLimitRule(context: ValidationContext): ASTVisitor {
    let fieldCount = 0;

    function measureDepth(node: { selectionSet?: { selections: readonly unknown[] } }, depth: number): number {
      if (!node.selectionSet) return depth;
      let max = depth;
      for (const sel of node.selectionSet.selections as Array<{
        kind: string;
        selectionSet?: { selections: readonly unknown[] };
        name?: { value: string };
      }>) {
        if (sel.kind === Kind.FIELD) {
          fieldCount += 1;
          if (fieldCount > MAX_FIELD_COUNT) {
            context.reportError(
              new GraphQLError(`Query exceeds maximum field count of ${MAX_FIELD_COUNT}`, {
                extensions: { code: 'BAD_USER_INPUT' },
              }),
            );
            return max;
          }
          const d = measureDepth(sel, depth + 1);
          if (d > max) max = d;
        } else if (sel.kind === Kind.INLINE_FRAGMENT) {
          const d = measureDepth(sel, depth);
          if (d > max) max = d;
        }
      }
      return max;
    }

    return {
      OperationDefinition(node) {
        const depth = measureDepth(node, 0);
        if (depth > MAX_QUERY_DEPTH) {
          context.reportError(
            new GraphQLError(`Query exceeds maximum depth of ${MAX_QUERY_DEPTH}`, {
              extensions: { code: 'BAD_USER_INPUT' },
            }),
          );
        }
      },
    };
  };
}
