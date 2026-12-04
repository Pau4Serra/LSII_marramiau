package com.tecnocampus.LS2.protube_back.services;

import com.tecnocampus.LS2.protube_back.persistance.CategoryRepository;
import com.tecnocampus.LS2.protube_back.model.dto.ResponseDTO.CategoryResponseDTO;
import org.springframework.stereotype.Service;

import java.util.Comparator;
import java.util.List;

@Service
public class CategoryService {
    private final CategoryRepository categories;

    public CategoryService(CategoryRepository categories) {
        this.categories = categories;
    }

    public List<CategoryResponseDTO> getCategories() {
        return categories.findAll().stream()
                .sorted(Comparator.comparingInt(category -> category.getId().ordinal()))
                .map(category -> new CategoryResponseDTO(category.getId(), category.getLabel()))
                .toList();
    }
}
