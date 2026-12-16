// QA-only module hook: lets Node's built-in TypeScript stripping load the Functions
// sources, which use extension-less relative imports (resolved by tsc in the real build).
export async function resolve(specifier, context, next) {
  try {
    return await next(specifier, context);
  } catch (error) {
    if ((specifier.startsWith('./') || specifier.startsWith('../')) && error?.code === 'ERR_MODULE_NOT_FOUND') {
      return next(specifier + '.ts', context);
    }
    throw error;
  }
}
