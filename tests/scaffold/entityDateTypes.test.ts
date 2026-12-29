import { afterEach, beforeEach, describe, expect, it } from "vitest";
import * as fs from "fs-extra";
import * as os from "node:os";
import * as path from "node:path";

import { egovAddEntity } from "../../src/tools/egovAddEntity.js";
import { generateScaffoldProject } from "../../src/utils/scaffold/scaffoldGenerator.js";

describe("엔티티 VO의 DATE / DATETIME 타입", () => {
  let tmpRoot: string;
  const projectName = "board-web";
  const board = { projectName, packageName: "egovframework.example.board", entityName: "Board", description: "" };
  const readVO = (name: string) => fs.readFile(
    path.join(tmpRoot, projectName, "src/main/java/egovframework/example", name.toLowerCase(), "service", `${name}VO.java`),
    "utf8",
  );

  beforeEach(async () => {
    tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), "egov-date-types-"));
  });
  afterEach(async () => {
    await fs.remove(tmpRoot);
  });

  it.each([
    ["boot", "5.1"],
    ["boot", "4.3"],
    ["war", "4.3"],
  ] as const)("%s %s 최초·추가 VO의 Date 충돌을 피하고 5.1 등록 폼의 필수 여부를 보존한다", async (projectType, stackVersion) => {
    const textColumns = `TITLE VARCHAR(200) NOT NULL, DESCRIPTION VARCHAR(100),
                         SUMMARY VARCHAR(650) NOT NULL, MEMO VARCHAR(600)`;
    await generateScaffoldProject({
      ...board, outputPath: tmpRoot, projectType, stackVersion,
      ddl: `CREATE TABLE BOARD (ID VARCHAR(20) PRIMARY KEY, ${textColumns}, PUB_DT DATE, REG_DT DATETIME, MOD_DT TIMESTAMP)`,
    });
    await egovAddEntity({
      projectPath: path.join(tmpRoot, projectName),
      packageName: "egovframework.example.member",
      entityName: "Member",
      ddl: `CREATE TABLE MEMBER (ID VARCHAR(20) PRIMARY KEY, ${textColumns}, REG_DT DATETIME, PUB_DT DATE, MOD_DT TIMESTAMP)`,
    });

    for (const name of ["Board", "Member"]) {
      const vo = await readVO(name);
      expect(vo).not.toMatch(/import java\.(sql|util)\.Date;/);
      expect(vo).toContain("private java.sql.Date pubDt;");
      expect(vo).toContain("private java.util.Date regDt;");
      expect(vo).toContain("import java.sql.Timestamp;");
      expect(vo).toContain("private Timestamp modDt;");
      if (stackVersion === "5.1") {
        expect(vo).toContain("public java.sql.Date getPubDt()");
        expect(vo).toContain("public void setPubDt(java.sql.Date pubDt)");
        expect(vo).toContain("public java.util.Date getRegDt()");
        expect(vo).toContain("public void setRegDt(java.util.Date regDt)");

        const module = name.toLowerCase();
        const html = await fs.readFile(
          path.join(tmpRoot, projectName, "src/main/resources/templates/thymeleaf", module, `egov${name}Register.html`),
          "utf8",
        );
        const field = (tag: string, id: string) => html.match(new RegExp(String.raw`<${tag}\b[^>]*\bid="${id}"[^>]*>`))?.[0];
        for (const [tag, required, optional] of [
          ["input", "title", "description"],
          ["textarea", "summary", "memo"],
        ]) {
          expect(field(tag, required)).toContain(`th:placeholder="#{confirm.required.${module}.${required}}"`);
          const optionalField = field(tag, optional);
          expect(optionalField).toBeDefined();
          expect(optionalField).not.toContain("confirm.required.");
        }
      }
    }
  });

  it.each([
    ["DATE", "java.sql.Date"],
    ["DATETIME", "java.util.Date"],
  ])("%s만 반복되면 한 번 import하고 단순명을 유지한다", async (sqlType, javaType) => {
    await generateScaffoldProject({
      ...board, outputPath: tmpRoot, projectType: "boot", stackVersion: "5.1",
      ddl: `CREATE TABLE BOARD (ID VARCHAR(20) PRIMARY KEY, PUB_DT ${sqlType}, REG_DT ${sqlType})`,
    });
    const vo = await readVO("Board");
    expect(vo.match(/import java\.(sql|util)\.Date;/g)).toEqual([`import ${javaType};`]);
    expect(vo).toContain("private Date pubDt;");
    expect(vo).toContain("private Date regDt;");
    expect(vo).toContain("public Date getPubDt()");
    expect(vo).toContain("public void setRegDt(Date regDt)");
  });
});
