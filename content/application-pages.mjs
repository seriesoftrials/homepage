import applications from "./applications.json" with { type: "json" };

export const currentApplicationPath = `/application/${applications.current}`;
export const applicationWritePath = `${currentApplicationPath}/write`;

export const applicationPages = Object.keys(applications.cohorts).flatMap(cohort => {
  const path = `/application/${cohort}`;
  if (cohort !== applications.current) {
    return [{ cohort, view: "archive", path }];
  }
  return ["write", "edit"].map(view => ({ cohort, view, path: `${path}/${view}` }));
});
