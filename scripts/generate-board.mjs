import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const [stackVersion, projectType, outputPath] = process.argv.slice(2);
const projectName = "board-app";
const client = new Client({ name: "generated-project-test", version: "1.0.0" });

async function generate(name, args) {
  const result = await client.callTool({ name, arguments: { ...args, withAttachment: false } });
  if (result.isError) {
    throw new Error(`${name}: ${result.content.map(item => item.text).join("\n")}`);
  }
}

try {
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: [join(import.meta.dirname, "../build/index.js")],
  }));
  await generate("egov_scaffold_project", {
    outputPath, projectName, stackVersion, projectType,
    packageName: "egovframework.example.board",
    entityName: "Board",
    ddl: `CREATE TABLE BOARD (
      BOARD_ID VARCHAR(20) NOT NULL PRIMARY KEY,
      TITLE VARCHAR(200) NOT NULL COMMENT '게시판명'
    )`,
  });
  await generate("egov_add_entity", {
    projectPath: join(outputPath, projectName),
    packageName: "egovframework.example.article",
    entityName: "Article",
    autoApplyMenu: true,
    ddl: `CREATE TABLE ARTICLE (
      ARTICLE_ID VARCHAR(20) NOT NULL PRIMARY KEY,
      BOARD_ID VARCHAR(20) NOT NULL,
      TITLE VARCHAR(200) NOT NULL COMMENT '게시글명',
      FOREIGN KEY (BOARD_ID) REFERENCES BOARD (BOARD_ID)
    )`,
  });
} finally {
  await client.close();
}
