require 'xcodeproj'
project = Xcodeproj::Project.open('ios/App/App.xcodeproj')
app = project.targets.find { |t| t.name == 'App' }
tests = project.new_target(:ui_test_bundle, 'HommyUITests', :ios, '15.0')
tests.add_dependency(app)
tests.add_file_references([project.main_group.new_file('notification.swift')])
tests.build_configurations.each do |c|
  c.build_settings["PRODUCT_NAME"] = "HommyUITests"
  c.build_settings["PRODUCT_MODULE_NAME"] = "HommyUITests"
  c.build_settings['TEST_TARGET_NAME'] = 'App'
  c.build_settings['PRODUCT_BUNDLE_IDENTIFIER'] = 'co.com.homeeasy.hommy.tests'
  c.build_settings['GENERATE_INFOPLIST_FILE'] = 'YES'
  c.build_settings['SWIFT_VERSION'] = '5.0'
end
project.root_object.attributes['TargetAttributes'] ||= {}
project.root_object.attributes['TargetAttributes'][tests.uuid] = { 'TestTargetID' => app.uuid }
project.save
scheme = Xcodeproj::XCScheme.new
scheme.add_build_target(app)
scheme.add_build_target(tests)
scheme.set_launch_target(app)
scheme.add_test_target(tests)
scheme.save_as(project.path, 'HommyTests', true)
