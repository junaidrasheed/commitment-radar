// lookup_person, get_project_team, resolve_date.
import "server-only";
import { z } from "zod";
import { resolveDate } from "@/lib/engines/dates";
import { lookupPerson } from "@/lib/engines/directory";
import { defineTool, fail, ok, type Tool } from "./types";

export const peopleDateTools: Tool[] = [
  defineTool({
    name: "lookup_person", description: "All plausible directory matches for a name, with scores. Never picks one when several match.",
    args: z.strictObject({ name: z.string().min(1).max(80) }),
    run: ({ name }, ctx) => ok(lookupPerson(name, ctx.data.people)),
  }),
  defineTool({
    name: "get_project_team", description: "People and roles on a project, including client contacts, and its team.",
    args: z.strictObject({ projectId: z.string() }),
    run: ({ projectId }, ctx) => {
      const p = ctx.data.projects.find((x) => x.id === projectId);
      if (!p) return fail("NOT_FOUND", `Unknown project ${projectId}`);
      if (projectId !== ctx.projectId) return fail("OUT_OF_SCOPE", `Project ${projectId} is outside this task`);
      const team = ctx.data.teams.find((t) => t.id === p.teamId);
      return ok({
        projectId, team: team ? { teamId: team.id, name: team.name, managerPersonId: team.managerPersonId } : null, projectManagerPersonId: p.managerPersonId,
        people: ctx.data.people.filter((x) => x.projectIds.includes(projectId)).map((x) => ({
          personId: x.id, name: x.name, title: x.title, organisation: x.organisation, clientContact: p.clientContactIds.includes(x.id),
        })),
      });
    },
  }),
  defineTool({
    name: "resolve_date", description: "Resolve a deadline phrase relative to the meeting start. The only source of dates. Returns a callId to cite.",
    args: z.strictObject({ phrase: z.string().min(1).max(120), sourceDateTime: z.string(), timezone: z.string() }),
    run: ({ phrase, sourceDateTime, timezone }) => {
      if (Number.isNaN(Date.parse(sourceDateTime))) return fail("BAD_ARGS", "sourceDateTime must be ISO 8601 with offset");
      return ok(resolveDate(phrase, sourceDateTime, timezone));
    },
  }),
];
