export function requirePage(actual, expected) {
  const here=new URL(actual), goal=new URL(expected);
  if (!['http:','https:'].includes(goal.protocol) || here.username || here.password ||
      goal.username || goal.password || here.origin!==goal.origin || here.pathname!==goal.pathname ||
      (goal.search && goal.search!==here.search) || (goal.hash && goal.hash!==here.hash))
    throw Error('Unexpected page: check protocol, host and path; homepage resets settings');
}
