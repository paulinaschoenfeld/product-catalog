package com.example.productcatalog.generator;

import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;

@Configuration(proxyBeanMethods = false)
@Profile("generate")
@EnableConfigurationProperties(GeneratorSettings.class)
public class GeneratorConfiguration {
    @Bean
    ApplicationRunner catalogGeneratorRunner(CatalogGenerator generator, GeneratorSettings settings,
                                             ConfigurableApplicationContext context) {
        return arguments -> {
            generator.generate(settings);
            context.close();
        };
    }
}
