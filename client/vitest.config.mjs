export default {
  test: {
    // Board and sign-in tests must not share cached Firebase modules or mocks.
    isolate: true,
    pool: 'threads',
    maxWorkers: 1,
  },
};
