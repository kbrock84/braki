// The release workflow validates SemVer before packaging.
export function npmChannel(version) {
  const [core] = version.split('+', 1);
  return core.match(/-([^.]+)/)?.[1] ?? 'latest';
}
