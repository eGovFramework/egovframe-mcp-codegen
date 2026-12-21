/**
 * egov_add_query_view — Number 컬럼이 세 스택에서 오른쪽으로 정렬되는지 검증한다.
 * 셀에 붙은 클래스만 보면 CSS 에 규칙이 없어도 통과하므로, 산출물의 화면과 CSS 를 함께 대조한다.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as fs from "fs-extra";
import * as os from "node:os";
import * as path from "node:path";

import { egovAddQueryView } from "../../src/tools/egovAddQueryView.js";
import { generateScaffoldProject } from "../../src/utils/scaffold/scaffoldGenerator.js";

const STACKS = [
  {
    label: "5.1 Boot",
    projectType: "boot",
    stackVersion: "5.1",
    view: "src/main/resources/templates/thymeleaf/report/egovPayReportList.html",
    css: "src/main/resources/static/css/egovframe.css",
  },
  {
    label: "4.3 Boot",
    projectType: "boot",
    stackVersion: "4.3",
    view: "src/main/resources/templates/thymeleaf/egovPayReportList.html",
    css: "src/main/resources/static/css/egovframe.css",
  },
  {
    label: "4.3 WAR",
    projectType: "war",
    stackVersion: "4.3",
    view: "src/main/webapp/WEB-INF/jsp/egovframework/example/report/egovPayReportList.jsp",
    css: "src/main/webapp/css/egovframe.css",
  },
] as const;

let tmpRoot: string;

beforeEach(async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), "egov-qv-align-"));
});
afterEach(async () => {
  vi.restoreAllMocks();
  await fs.remove(tmpRoot);
});

/** 표의 셀 클래스에 적용되는 text-align 값. 규칙이 없으면 undefined. */
function cellTextAlign(css: string, cellClass: string): string | undefined {
  const selector = `.krds-table-wrap .tbl.data .${cellClass}`;
  for (const [, selectors, body] of css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (selectors.split(",").some((s) => s.trim() === selector)) {
      return /text-align:\s*([\w-]+)/.exec(body)?.[1];
    }
  }
  return undefined;
}

describe("Query view Number 컬럼 정렬", () => {
  it.each(STACKS)("$label 은 format 유무와 관계없이 오른쪽으로 정렬한다", async (stack) => {
    const projectDir = path.join(tmpRoot, "hr-app");
    await generateScaffoldProject({
      projectName: "hr-app",
      packageName: "egovframework.example.employee",
      outputPath: tmpRoot,
      entityName: "Employee",
      ddl: "CREATE TABLE EMPLOYEE (ID VARCHAR(20) NOT NULL PRIMARY KEY, SALARY DECIMAL(12,2))",
      description: "",
      projectType: stack.projectType,
      stackVersion: stack.stackVersion,
    });
    await egovAddQueryView({
      projectPath: projectDir,
      packageName: "egovframework.example.report",
      viewName: "PayReport",
      sql: "SELECT e.ID AS id, e.SALARY AS amount, e.SALARY AS rawAmount FROM EMPLOYEE e",
      columns: [
        { alias: "id", label: "ID" },
        { alias: "amount", label: "금액", type: "Number", format: "#,##0" },
        { alias: "rawAmount", label: "원금액", type: "Number" },
      ],
    });

    const view = await fs.readFile(path.join(projectDir, stack.view), "utf-8");
    const css = await fs.readFile(path.join(projectDir, stack.css), "utf-8");
    for (const alias of ["amount", "rawAmount"]) {
      const cellClass = new RegExp(`<td class="([\\w-]+)"[^\\n]*result\\.${alias}\\b`).exec(view)?.[1];
      expect(cellClass, alias).toBeDefined();
      expect(cellTextAlign(css, cellClass!), `${alias}: .${cellClass}`).toBe("right");
    }
  });
});
