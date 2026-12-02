package com.tecnocampus.LS2.protube_back.services;

import com.tecnocampus.LS2.protube_back.model.Category;
import com.tecnocampus.LS2.protube_back.model.dto.ResponseDTO.CategoryResponseDTO;
import org.springframework.stereotype.Service;

import java.util.Arrays;
import java.util.List;

@Service
public class CategoryService {
    public List<CategoryResponseDTO> getCategories() {
        return Arrays.stream(Category.values())
                .map(category -> new CategoryResponseDTO(category, category.getLabel()))
                .toList();
    }
}
