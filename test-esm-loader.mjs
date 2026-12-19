
export async function resolve(specifier, context, nextResolve) {
  if (
    specifier.startsWith('.') &&
    !specifier.endsWith('.js') &&
    !specifier.endsWith('.mjs') &&
    !specifier.endsWith('.json')
  ) {
    try {
      return await nextResolve(
        `${specifier}.js`,
        context
      );
    } catch {
      // Fall through to Node's normal resolver.
    }
  }

  return nextResolve(specifier, context);
}

export async function load(url, context, nextLoad) {
  const isProjectSource =
    url.startsWith('file:') &&
    url.includes('/src/') &&
    url.endsWith('.js');

  if (isProjectSource) {
    const result = await nextLoad(url, {
      ...context,
      format: 'module',
    });

    return {
      ...result,
      format: 'module',
    };
  }

  return nextLoad(url, context);
}
