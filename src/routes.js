export const isAuthorizedPath = (path, authorizedPaths) =>
  authorizedPaths.some((authorizedPath) => {
    if (authorizedPath === '/') return path === '/'

    return path === authorizedPath || path.startsWith(authorizedPath)
  })
