/** @type {import('jest').Config} */
module.exports = {
  preset: "ts-jest",
  testEnvironment: "node",
  roots: ["<rootDir>/tests"],
  testMatch: ["**/*.test.ts"],
  transformIgnorePatterns: ["node_modules/(?!(jose)/)"],
  transform: {
    "^.+\\.ts$": ["ts-jest", { tsconfig: { module: "commonjs", target: "ES2022", esModuleInterop: true } }],
    "^.+\\.js$": "babel-jest",
  },
  moduleNameMapper: {
    "^@/lib/auth$": "<rootDir>/tests/stubs/auth.ts",
    "^@/(.*)$": "<rootDir>/src/$1",
  },
  setupFiles: ["dotenv/config"],
  testTimeout: 20000,
};
