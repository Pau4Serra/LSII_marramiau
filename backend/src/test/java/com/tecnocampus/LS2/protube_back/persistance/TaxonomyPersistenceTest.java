package com.tecnocampus.LS2.protube_back.persistance;

import com.tecnocampus.LS2.protube_back.model.Category;
import com.tecnocampus.LS2.protube_back.model.CategoryCode;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

import static org.junit.jupiter.api.Assertions.assertThrows;

@DataJpaTest(showSql = false)
@ActiveProfiles("dev")
class TaxonomyPersistenceTest {
    @Autowired CategoryRepository categories;
    @Autowired JdbcTemplate jdbc;

    @Test
    void databaseRejectsDuplicateCategoryCodes() {
        categories.saveAndFlush(new Category(CategoryCode.MUSIC));
        assertThrows(DataIntegrityViolationException.class,
                () -> jdbc.update("insert into category (id, label) values ('MUSIC', 'Another label')"));
    }

    @Test
    void databaseRejectsDuplicateCategoryLabels() {
        categories.saveAndFlush(new Category(CategoryCode.MUSIC));
        assertThrows(DataIntegrityViolationException.class,
                () -> jdbc.update("insert into category (id, label) values ('SPORTS', 'Music')"));
    }
}
