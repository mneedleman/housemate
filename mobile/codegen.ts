import type { CodegenConfig } from '@graphql-codegen/cli';

// Generates a typed `XDocument` for each operation in src/graphql, for Apollo's own hooks:
//   useQuery(CurrentUserDocument)  /  useMutation(LoginDocument)
// The mobile app keeps its own copy of the operations and types, separate from client/.
//
// Run against the dev API:  npm run compile
const config: CodegenConfig = {
    schema: process.env.GRAPHQL_SCHEMA_URL ?? 'http://localhost:3000/graphql',
    documents: ["src/graphql/**/*.gql"],
    generates: {
        "./src/__generated__/types.ts": {
            plugins: ["typescript-operations", "typed-document-node"],
            config: {
                enumsAsTypes: true,
                scalars: {
                    ISO8601DateTime: "string",
                    // Calendar dates, "2026-12-20"
                    ISO8601Date: "string",
                    // The API's JSON fields are the auth mutations, which return { token } (signup without an
                    // invitation returns { verificationSent: true } instead)
                    JSON: "{ token?: string | null, verificationSent?: boolean | null }",
                },
            },
        }
    }
};

export default config;
