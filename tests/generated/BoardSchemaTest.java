import static org.junit.jupiter.api.Assertions.assertThrows;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLIntegrityConstraintViolationException;
import java.sql.Statement;

import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.datasource.init.ScriptUtils;

class BoardSchemaTest {
    @Test
    void articleRequiresAnExistingBoard() throws Exception {
        try (Connection db = DriverManager.getConnection("jdbc:hsqldb:mem:board", "sa", "");
             Statement sql = db.createStatement()) {
            ScriptUtils.executeSqlScript(db, new ClassPathResource("db/boarddb.sql"));
            String article = "INSERT INTO ARTICLE (ARTICLE_ID, BOARD_ID, TITLE) VALUES ('A1', 'B1', 'Article')";
            assertThrows(SQLIntegrityConstraintViolationException.class, () -> sql.executeUpdate(article));
            sql.executeUpdate("INSERT INTO BOARD (BOARD_ID, TITLE) VALUES ('B1', 'Board')");
            sql.executeUpdate(article);
        }
    }
}
