import { afterEach, beforeEach, describe, expect, it } from "vitest";
import * as fs from "fs-extra";
import * as os from "node:os";
import * as path from "node:path";
import { egovAddEntity } from "../../src/tools/egovAddEntity.js";
import { generateScaffoldProject } from "../../src/utils/scaffold/scaffoldGenerator.js";

const stacks = [
  { projectType: "boot", stackVersion: "5.1" },
  { projectType: "boot", stackVersion: "4.3" },
  { projectType: "war", stackVersion: "4.3" },
] as const;

describe.each(stacks)("$stackVersion $projectType 선택 외래키 바인딩", ({ projectType, stackVersion }) => {
  let root: string;
  beforeEach(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), "egov-fk-"));
  });
  afterEach(async () => {
    await fs.remove(root);
  });

  it("날짜가 없는 첫 엔티티와 같은 부모를 여러 번 참조하는 추가 엔티티 모두 선택 문자열 FK만 변환한다", async () => {
    const projectPath = path.join(root, "campus");
    const controller = (name: string) => fs.readFile(path.join(projectPath,
      `src/main/java/egovframework/example/${name.toLowerCase()}/web/Egov${name}Controller.java`), "utf8");
    await generateScaffoldProject({
      projectName: "campus", packageName: "egovframework.example.department", entityName: "Department",
      outputPath: root, description: "", projectType, stackVersion,
      ddl: `CREATE TABLE DEPARTMENT (
        DEPT_ID VARCHAR(32) PRIMARY KEY, NAME VARCHAR(80), PARENT_ID VARCHAR(32) REFERENCES DEPARTMENT(DEPT_ID)
      )`,
    });
    const department = await controller("Department");
    expect(department).toContain('registerCustomEditor(String.class, "parentId",');
    expect(department).toContain("import org.springframework.web.bind.annotation.InitBinder;");

    await egovAddEntity({
      projectPath, packageName: "egovframework.example.student", entityName: "Student", withAttachment: false,
      ddl: `CREATE TABLE STUDENT (
        STUDENT_ID VARCHAR(32) PRIMARY KEY, JOIN_DT DATE, CREATED_AT DATETIME, UPDATED_AT TIMESTAMP,
        NAME VARCHAR(80) NOT NULL, NOTE VARCHAR(80),
        DEPT_ID VARCHAR(32), ALT_ID VARCHAR(32), HOME_ID VARCHAR(32) NOT NULL, ROOM_ID INT,
        FOREIGN KEY (DEPT_ID) REFERENCES DEPARTMENT(DEPT_ID),
        FOREIGN KEY (ALT_ID) REFERENCES DEPARTMENT(DEPT_ID),
        FOREIGN KEY (HOME_ID) REFERENCES DEPARTMENT(DEPT_ID),
        FOREIGN KEY (ROOM_ID) REFERENCES ROOM(ID)
      )`,
    });
    const student = await controller("Student");
    expect(student).toContain("selectDepartmentComboList()");
    expect(student.match(/registerCustomEditor\(String\.class, [^,]+,/g)).toEqual([
      'registerCustomEditor(String.class, "deptId",',
      'registerCustomEditor(String.class, "altId",',
    ]);
    if (projectType === "war") {
      expect(student).toContain("new StringTrimmerEditor(true)");
    } else {
      expect(student).toContain('setValue("".equals(text) ? null : text)');
      expect(student).toContain("registerCustomEditor(Date.class,");
    }
    if (stackVersion === "5.1") {
      expect(student).toContain('registerCustomEditor(java.util.Date.class, "createdAt",');
      expect(student).toContain("registerCustomEditor(Timestamp.class,");
      const form = await fs.readFile(path.join(projectPath,
        "src/main/resources/templates/thymeleaf/student/egovStudentRegister.html"), "utf8");
      expect(form).toContain('th:field="*{createdAt}"');
      expect(form).toContain('th:field="*{updatedAt}"');
      expect(form).toContain("confirm.required.student.name");
      expect(form).not.toContain("confirm.required.student.note");
    }
  });
});
